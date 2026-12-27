import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityLogEntry,
  MemberAccount,
  MemberAccountType,
  MemberCredentialSecret,
  Player,
  RolePasswordHashes,
  RolePasswords,
  SaveRevisionEntry,
  UserRole,
} from '../types/football';
import {
  DEFAULT_ROLE_PASSWORDS,
  ManagedCredentialRole,
  verifyMemberCredentials,
  verifyRoleCredentials,
} from '../utils/roleAuth';
import { formatRevisionDateTime, ProtokollRestorePlan } from '../utils/revisionUtils';
import {
  X,
  Lock,
  ShieldAlert,
  User,
  KeyRound,
  Copy,
  Check,
  History,
  Trash2,
  Eye,
  EyeOff,
  Search,
  Pencil,
  UserPlus,
  UserCheck,
  Ban,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ChevronRight,
  LogOut,
  ArrowLeft,
  RefreshCw,
  Cloud,
  RotateCcw,
  Save,
  Loader2,
  AlertTriangle,
} from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (
    username: string,
    role: UserRole,
    meta?: {
      accountId?: string;
      accountType?: MemberAccountType;
      linkedPlayerId?: string;
    }
  ) => void;
  currentRole: UserRole;
  currentUsername: string;
  currentAccountType?: MemberAccountType;
  rolePasswords?: RolePasswords;
  rolePasswordHashes?: RolePasswordHashes | null;
  onUpdateRolePassword?: (role: ManagedCredentialRole, newPassword: string) => void;
  activityLog?: ActivityLogEntry[];
  onClearActivityLog?: () => void;
  players?: Player[];
  memberAccounts?: MemberAccount[];
  onRegisterMemberAccount?: (payload: {
    username: string;
    displayName: string;
    accountType: MemberAccountType;
    linkedPlayerId?: string;
    linkedPlayerName?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; warning?: string }>;
  onAdminCreateMemberAccount?: (payload: {
    username: string;
    displayName: string;
    accountType: MemberAccountType;
    linkedPlayerId?: string;
    linkedPlayerName?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onApproveMemberAccount?: (id: string) => void;
  onBlockMemberAccount?: (id: string) => void;
  onResetMemberPassword?: (id: string, newPassword: string) => Promise<void> | void;
  onDeleteMemberAccount?: (id: string) => void;
  initialTab?: 'login' | 'register' | 'requests' | 'accounts' | 'log' | 'revisions' | 'password';
  memberCredentials?: Record<string, MemberCredentialSecret>;
  onChangeOwnMemberPassword?: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onChangeMemberPasswordByCredentials?: (
    username: string,
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  isFirebaseAdmin?: boolean;
  onConnectFirebaseAdmin?: () => void;
  pendingLoginSignalAtMs?: number | null;
  onRefreshAccounts?: () => Promise<{ pendingCount: number; totalCount: number; cloudChecked?: boolean; signalDetected?: boolean } | void> | void;
  prefillUsername?: string | null;
  hasPersonalAccount?: boolean;
  loginConfirmedAccount?: MemberAccount | null;
  revisions?: SaveRevisionEntry[];
  isLoadingRevisions?: boolean;
  isRestoringRevision?: boolean;
  onRefreshRevisions?: () => Promise<void> | void;
  onRestoreRevision?: (revision: SaveRevisionEntry) => Promise<void> | void;
  onDeleteRevision?: (revisionId: string) => Promise<void> | void;
  onAnalyzeProtokollRestore?: (entry: ActivityLogEntry) => ProtokollRestorePlan | null;
  onRestoreFromProtokoll?: (entry: ActivityLogEntry) => Promise<void> | void;
}

const ROLE_META: Array<{
  id: ManagedCredentialRole;
  title: string;
  roleHint: string;
  username: string;
  altUsernames: string;
  accentClass: string;
  badgeLabel: string;
  badgeClass: string;
}> = [
  {
    id: 'admin',
    title: 'Admin (Vollzugriff)',
    roleHint: 'Alles verwalten, Spieler-/Eltern-Logins freigeben & Passwörter ändern',
    username: 'Admin',
    altUsernames: 'Nihat, n.gökler',
    accentClass: 'bg-red-50/90 border-red-200 text-red-950',
    badgeLabel: 'Admin wählen',
    badgeClass: 'bg-red-600 text-white',
  },
  {
    id: 'trainer',
    title: 'Trainer (Kader, Termine, Noten, Wäsche)',
    roleHint: 'Kader, Kalender, Leistungsnoten, Nominierung & Wäsche (ohne Kasse)',
    username: 'Trainer',
    altUsernames: '',
    accentClass: 'bg-amber-50/90 border-amber-200 text-amber-950',
    badgeLabel: 'Trainer wählen',
    badgeClass: 'bg-amber-600 text-white',
  },
  {
    id: 'kasse',
    title: 'Kassenwart (Kasse & Beiträge)',
    roleHint: 'Alle Mitglieder-Rechte + Kasse & Beiträge bearbeiten und speichern',
    username: 'Kasse',
    altUsernames: '',
    accentClass: 'bg-emerald-50/90 border-emerald-200 text-emerald-950',
    badgeLabel: 'Kasse wählen',
    badgeClass: 'bg-emerald-600 text-white',
  },
];

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLogin,
  currentRole,
  currentUsername,
  currentAccountType,
  rolePasswords = DEFAULT_ROLE_PASSWORDS,
  rolePasswordHashes = null,
  onUpdateRolePassword,
  activityLog = [],
  onClearActivityLog,
  players = [],
  memberAccounts = [],
  onRegisterMemberAccount,
  onAdminCreateMemberAccount,
  onApproveMemberAccount,
  onBlockMemberAccount,
  onResetMemberPassword,
  onDeleteMemberAccount,
  initialTab,
  memberCredentials = {},
  onChangeOwnMemberPassword,
  onChangeMemberPasswordByCredentials,
  isFirebaseAdmin = false,
  onConnectFirebaseAdmin,
  pendingLoginSignalAtMs = null,
  onRefreshAccounts,
  prefillUsername = null,
  hasPersonalAccount = false,
  loginConfirmedAccount = null,
  revisions = [],
  isLoadingRevisions = false,
  isRestoringRevision = false,
  onRefreshRevisions,
  onRestoreRevision,
  onDeleteRevision,
  onAnalyzeProtokollRestore,
  onRestoreFromProtokoll,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showInputPassword, setShowInputPassword] = useState(false);
  const [selectedRoleNotice, setSelectedRoleNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'login' | 'register' | 'requests' | 'accounts' | 'log' | 'revisions' | 'password'
  >('login');
  const [showStaffPasswordsPopup, setShowStaffPasswordsPopup] = useState(false);
  const [showPasswords, setShowPasswords] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealedMemberPwIds, setRevealedMemberPwIds] = useState<Record<string, boolean>>({});

  // Member self-service password change state
  const [ownUsernameDraft, setOwnUsernameDraft] = useState('');
  const [ownCurrPw, setOwnCurrPw] = useState('');
  const [ownNewPw, setOwnNewPw] = useState('');
  const [ownConfirmPw, setOwnConfirmPw] = useState('');
  const [ownShowPw, setOwnShowPw] = useState(false);
  const [ownPwError, setOwnPwError] = useState<string | null>(null);
  const [ownPwSuccess, setOwnPwSuccess] = useState<string | null>(null);
  const [isChangingOwnPw, setIsChangingOwnPw] = useState(false);

  // Admin inline staff password edit state inside popup
  const [editingRole, setEditingRole] = useState<ManagedCredentialRole | null>(null);
  const [draftNewPassword, setDraftNewPassword] = useState('');
  const [passwordEditError, setPasswordEditError] = useState<string | null>(null);

  // Member registration state (for players & parents)
  const [regType, setRegType] = useState<MemberAccountType>('spieler');
  const [regLinkedPlayerId, setRegLinkedPlayerId] = useState<string>('');
  const [regSelectedPlayerBackup, setRegSelectedPlayerBackup] = useState<{
    id: string;
    number: number;
    firstName: string;
    lastName?: string;
  } | null>(null);
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regShowPw, setRegShowPw] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  // Admin direct account creation + reset password state
  const [adminNewType, setAdminNewType] = useState<MemberAccountType>('spieler');
  const [adminNewPlayerId, setAdminNewPlayerId] = useState<string>('');
  const [adminNewDisplayName, setAdminNewDisplayName] = useState('');
  const [adminNewUsername, setAdminNewUsername] = useState('');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminCreateMsg, setAdminCreateMsg] = useState<string | null>(null);
  const [adminAccountSearch, setAdminAccountSearch] = useState('');
  const [accountSortOrder, setAccountSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [showAdminCreateForm, setShowAdminCreateForm] = useState(false);
  const [resettingAccountId, setResettingAccountId] = useState<string | null>(null);
  const [resetPasswordDraft, setResetPasswordDraft] = useState('');
  const [isRefreshingAccounts, setIsRefreshingAccounts] = useState(false);
  const [refreshStatusNotice, setRefreshStatusNotice] = useState<string | null>(null);

  // Audit log filters & Protokoll point-in-time restore selection
  const [logRoleFilter, setLogRoleFilter] = useState<'all' | 'admin' | 'kasse' | 'trainer' | 'guest'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [selectedLogEntry, setSelectedLogEntry] = useState<ActivityLogEntry | null>(null);

  // Revisions UI state
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);
  const [confirmRestoreRevisionId, setConfirmRestoreRevisionId] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const prevPrefillRef = useRef<string | null>(null);
  const isAdmin = currentRole === 'admin' || currentRole === 'admin2';
  const isMember = currentRole === 'mitglied' || (hasPersonalAccount && currentRole !== 'guest');

  // Initialize state only on closed -> open transition (never wipe user's in-progress form on background syncs)
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      prevPrefillRef.current = null;
      return;
    }

    const justOpened = !wasOpenRef.current;
    const prefillChanged =
      Boolean(prefillUsername) && prefillUsername !== prevPrefillRef.current;
    wasOpenRef.current = true;
    prevPrefillRef.current = prefillUsername || null;

    if (justOpened) {
      setActiveTab(initialTab || 'login');
      setShowStaffPasswordsPopup(false);
      setShowAdminCreateForm(false);
      setError(null);
      setSelectedRoleNotice(null);
      setEditingRole(null);
      setPasswordEditError(null);
      setRegError(null);
      setRegSuccess(null);
      setOwnUsernameDraft(prefillUsername || '');
      setOwnCurrPw('');
      setOwnNewPw('');
      setOwnConfirmPw('');
      setOwnPwError(null);
      setOwnPwSuccess(null);
      setSelectedLogEntry(null);
      setConfirmRestoreRevisionId(null);
      if (initialTab === 'revisions') {
        void onRefreshRevisions?.();
      }
    }

    if ((justOpened || prefillChanged) && prefillUsername) {
      setUsername(prefillUsername);
      setPassword('');
      setTimeout(() => {
        passwordInputRef.current?.focus();
      }, 40);
    }
  }, [isOpen, initialTab, prefillUsername, onRefreshRevisions]);

  const activePlayers = useMemo(
    () => [...players].filter((p) => !p.isOffline).sort((a, b) => a.number - b.number),
    [players]
  );

  // Reconcile selected player ID if background cloud sync refreshes player records
  useEffect(() => {
    if (!regLinkedPlayerId || !regSelectedPlayerBackup || activePlayers.length === 0) return;
    if (activePlayers.some((p) => p.id === regLinkedPlayerId)) return;
    const byNumAndName = activePlayers.find(
      (p) =>
        p.number === regSelectedPlayerBackup.number &&
        p.firstName.trim().toLowerCase() === regSelectedPlayerBackup.firstName.trim().toLowerCase()
    );
    const byFirstName =
      byNumAndName ||
      activePlayers.find(
        (p) =>
          p.firstName.trim().toLowerCase() === regSelectedPlayerBackup.firstName.trim().toLowerCase()
      );
    if (byFirstName && byFirstName.id !== regLinkedPlayerId) {
      setRegLinkedPlayerId(byFirstName.id);
      setRegSelectedPlayerBackup({
        id: byFirstName.id,
        number: byFirstName.number,
        firstName: byFirstName.firstName,
        lastName: byFirstName.lastName,
      });
    }
  }, [activePlayers, regLinkedPlayerId, regSelectedPlayerBackup]);

  const pendingMemberAccounts = useMemo(
    () =>
      memberAccounts
        .filter((a) => a.status === 'pending')
        .sort((a, b) =>
          accountSortOrder === 'newest'
            ? (b.createdAtMs || 0) - (a.createdAtMs || 0)
            : (a.createdAtMs || 0) - (b.createdAtMs || 0)
        ),
    [memberAccounts, accountSortOrder]
  );

  const pendingAccountsCount = pendingMemberAccounts.length;

  const managedMemberAccounts = useMemo(
    () => memberAccounts.filter((a) => a.status !== 'pending'),
    [memberAccounts]
  );

  const sortedMemberAccounts = useMemo(() => {
    const q = adminAccountSearch.trim().toLowerCase();
    const filtered = managedMemberAccounts.filter((acc) => {
      if (!q) return true;
      return (
        acc.username.toLowerCase().includes(q) ||
        acc.displayName.toLowerCase().includes(q) ||
        (acc.linkedPlayerName || '').toLowerCase().includes(q)
      );
    });
    const orderRank = (s: MemberAccount['status']) =>
      s === 'approved' ? 0 : 1;
    const getEffectiveDateMs = (acc: MemberAccount) =>
      acc.status === 'approved'
        ? acc.approvedAtMs || acc.createdAtMs || 0
        : acc.createdAtMs || acc.approvedAtMs || 0;
    return [...filtered].sort((a, b) => {
      const diff = orderRank(a.status) - orderRank(b.status);
      if (diff !== 0) return diff;
      return accountSortOrder === 'newest'
        ? getEffectiveDateMs(b) - getEffectiveDateMs(a)
        : getEffectiveDateMs(a) - getEffectiveDateMs(b);
    });
  }, [managedMemberAccounts, adminAccountSearch, accountSortOrder]);

  const filteredLog = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return activityLog.filter((entry) => {
      const roleMatch =
        logRoleFilter === 'all'
          ? true
          : logRoleFilter === 'kasse'
          ? entry.actorRole === 'kasse' || entry.actorRole === 'kassenwart'
          : logRoleFilter === 'guest'
          ? entry.actorRole === 'guest' || entry.actorRole === 'mitglied'
          : entry.actorRole === logRoleFilter;

      const textMatch =
        !q ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.area.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q);

      return roleMatch && textMatch;
    });
  }, [activityLog, logRoleFilter, logSearch]);

  if (!isOpen) return null;

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim()) {
      setError('Bitte Benutzername eingeben.');
      return;
    }
    if (!password.trim()) {
      setError('Bitte Passwort manuell eingeben.');
      passwordInputRef.current?.focus();
      return;
    }

    setIsVerifying(true);
    try {
      // 1. Check Admin / Kasse / Trainer credentials
      const staffResult = await verifyRoleCredentials(
        username,
        password,
        rolePasswords,
        rolePasswordHashes
      );
      if (staffResult.ok && staffResult.displayUsername && staffResult.role) {
        onLogin(staffResult.displayUsername, staffResult.role);
        setPassword('');
        setSelectedRoleNotice(null);
        onClose();
        return;
      }

      // 2. Check individual Spieler / Eltern / Trainer / Kasse accounts (must be approved by Admin)
      const memberResult = await verifyMemberCredentials(username, password, memberAccounts);
      if (memberResult.ok && memberResult.account) {
        const mappedRole: UserRole =
          memberResult.account.accountType === 'trainer'
            ? 'trainer'
            : memberResult.account.accountType === 'kasse'
            ? 'kasse'
            : 'mitglied';
        onLogin(memberResult.account.displayName, mappedRole, {
          accountId: memberResult.account.id,
          accountType: memberResult.account.accountType,
          linkedPlayerId: memberResult.account.linkedPlayerId,
        });
        setPassword('');
        setSelectedRoleNotice(null);
        onClose();
        return;
      }

      if (memberResult.status === 'pending') {
        setError(
          'Dein Zugang wartet noch auf Freigabe durch den Admin (Nihat). Bitte kurz Bescheid geben.'
        );
        return;
      }
      if (memberResult.status === 'blocked') {
        setError('Dieser Zugang wurde vom Admin gesperrt.');
        return;
      }

      setError('Ungültige Anmeldedaten. Bitte prüfe Benutzername und Passwort.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSelectRoleForManualLogin = (targetUsername: string) => {
    setUsername(targetUsername);
    setPassword('');
    setError(null);
    setSelectedRoleNotice(targetUsername);
    setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 20);
  };

  const handleGuestContinue = () => {
    setPassword('');
    setError(null);
    setSelectedRoleNotice(null);
    onLogin('Gast', 'guest');
    onClose();
  };

  const handleSelectRegPlayer = (playerId: string, type: MemberAccountType) => {
    setRegLinkedPlayerId(playerId);
    const p =
      activePlayers.find((item) => item.id === playerId) ||
      (regSelectedPlayerBackup && regSelectedPlayerBackup.id === playerId
        ? regSelectedPlayerBackup
        : undefined);
    if (!p) {
      if (!playerId) setRegSelectedPlayerBackup(null);
      return;
    }
    setRegSelectedPlayerBackup({
      id: p.id,
      number: p.number,
      firstName: p.firstName,
      lastName: p.lastName,
    });
    const full = `${p.firstName} ${p.lastName || ''}`.trim();
    setRegDisplayName(type === 'eltern' ? `Eltern (${p.firstName})` : full);
    const cleanSlug = p.firstName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 14);
    const baseUser = type === 'eltern' ? `eltern.${cleanSlug}` : `${cleanSlug}${p.number || ''}`;
    const existingLower = new Set(memberAccounts.map((a) => a.username.trim().toLowerCase()));
    let candidate = baseUser;
    if (existingLower.has(candidate.toLowerCase())) {
      for (let suffix = 2; suffix <= 20; suffix++) {
        const nextCand = `${baseUser}_${suffix}`;
        if (!existingLower.has(nextCand.toLowerCase())) {
          candidate = nextCand;
          break;
        }
      }
    }
    setRegUsername(candidate);
  };

  const handleSelectAdminNewPlayer = (playerId: string, type: MemberAccountType) => {
    setAdminNewPlayerId(playerId);
    const p = activePlayers.find((item) => item.id === playerId);
    if (p) {
      const full = `${p.firstName} ${p.lastName || ''}`.trim();
      setAdminNewDisplayName(type === 'eltern' ? `Eltern (${p.firstName})` : full);
      const cleanSlug = p.firstName
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 14);
      setAdminNewUsername(type === 'eltern' ? `eltern.${cleanSlug}` : `${cleanSlug}${p.number || ''}`);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSuccess(null);
    if (!onRegisterMemberAccount) return;

    const cleanUser = regUsername.trim();
    const cleanName = regDisplayName.trim();
    const cleanPass = regPassword.trim();
    if (cleanUser.length < 3) {
      setRegError('Der Benutzername muss mindestens 3 Zeichen lang sein.');
      return;
    }
    if (!cleanName) {
      setRegError('Bitte vollständigen Namen eingeben.');
      return;
    }
    if (cleanPass.length < 4) {
      setRegError('Das Passwort muss mindestens 4 Zeichen lang sein.');
      return;
    }

    const requiresPlayerLink = regType === 'spieler' || regType === 'eltern';
    const linkedPlayer = requiresPlayerLink
      ? activePlayers.find((p) => p.id === regLinkedPlayerId) ||
        (regSelectedPlayerBackup && regSelectedPlayerBackup.id === regLinkedPlayerId
          ? regSelectedPlayerBackup
          : undefined)
      : undefined;
    if (requiresPlayerLink && activePlayers.length > 0 && !linkedPlayer) {
      setRegError(
        regType === 'eltern'
          ? 'Bitte das eigene Kind aus dem Kader auswählen.'
          : 'Bitte deinen Namen aus dem Kader auswählen.'
      );
      return;
    }
    setIsRegistering(true);
    try {
      const res = await onRegisterMemberAccount({
        username: cleanUser,
        displayName: cleanName,
        accountType: regType,
        linkedPlayerId: linkedPlayer?.id,
        linkedPlayerName: linkedPlayer
          ? `${linkedPlayer.firstName} ${linkedPlayer.lastName || ''}`.trim()
          : undefined,
        password: cleanPass,
      });
      if (res.ok) {
        setRegSuccess(
          `Antrag für "${cleanName}" (Benutzer: ${cleanUser}) gesendet! Sobald der Admin deinen Login freigibt, erscheint deine Login Bestätigung.`
        );
        if (res.warning) {
          setRegError(res.warning);
        }
        setRegPassword('');
        setUsername(cleanUser);
      } else {
        setRegError(res.error || 'Registrierung fehlgeschlagen.');
      }
    } finally {
      setIsRegistering(false);
    }
  };

  const handleAdminCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminCreateMsg(null);
    if (!onAdminCreateMemberAccount) return;
    if (adminNewUsername.trim().length < 3 || !adminNewDisplayName.trim() || adminNewPassword.trim().length < 4) {
      setAdminCreateMsg('Bitte Benutzername (min. 3), Name und Passwort (min. 4 Zeichen) angeben.');
      return;
    }
    const allowLink = adminNewType === 'spieler' || adminNewType === 'eltern';
    const linkedPlayer = allowLink ? activePlayers.find((p) => p.id === adminNewPlayerId) : undefined;
    const res = await onAdminCreateMemberAccount({
      username: adminNewUsername.trim(),
      displayName: adminNewDisplayName.trim(),
      accountType: adminNewType,
      linkedPlayerId: linkedPlayer?.id,
      linkedPlayerName: linkedPlayer
        ? `${linkedPlayer.firstName} ${linkedPlayer.lastName || ''}`.trim()
        : undefined,
      password: adminNewPassword.trim(),
    });
    if (res.ok) {
      setAdminCreateMsg(`✓ Login "${adminNewUsername.trim()}" erstellt und direkt freigegeben.`);
      setAdminNewUsername('');
      setAdminNewDisplayName('');
      setAdminNewPassword('');
      setAdminNewPlayerId('');
    } else {
      setAdminCreateMsg(res.error || 'Fehler beim Erstellen.');
    }
  };

  const startEditingPassword = (role: ManagedCredentialRole) => {
    setEditingRole(role);
    setDraftNewPassword(rolePasswords[role] || DEFAULT_ROLE_PASSWORDS[role]);
    setPasswordEditError(null);
  };

  const handleSaveEditedPassword = (role: ManagedCredentialRole) => {
    const trimmed = draftNewPassword.trim();
    if (trimmed.length < 3) {
      setPasswordEditError('Das Passwort muss mindestens 3 Zeichen lang sein.');
      return;
    }
    if (trimmed.length > 64) {
      setPasswordEditError('Das Passwort darf maximal 64 Zeichen lang sein.');
      return;
    }
    onUpdateRolePassword?.(role, trimmed);
    setEditingRole(null);
    setDraftNewPassword('');
    setPasswordEditError(null);
  };

  const formatLogTime = (iso: string | number) => {
    try {
      const d = new Date(iso);
      return `${d.toLocaleDateString('de-DE', {
        day: '2-digit',
        month: '2-digit',
      })} · ${d.toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
      })} Uhr`;
    } catch {
      return String(iso);
    }
  };

  const getRoleDisplay = (role: UserRole) => {
    if (role === 'admin') return 'Admin';
    if (role === 'kasse' || role === 'kassenwart') return 'Kassenwart';
    if (role === 'trainer') return 'Trainer';
    if (role === 'admin2') return 'Admin 2';
    if (role === 'mitglied') return 'Spieler / Eltern';
    return 'Gast';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white border border-slate-200 rounded-3xl w-full max-h-[92vh] flex flex-col shadow-2xl relative overflow-hidden ${
          isAdmin ? 'max-w-2xl' : 'max-w-lg'
        }`}
      >
        {/* Pinned Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 bg-white shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-red-600" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-black text-slate-900 leading-tight truncate">
                  Anmeldung &amp; Team-Zugänge
                </h2>
                <p className="text-[11px] text-slate-500 font-medium truncate">
                  Admin, Trainer, Kasse, Spieler oder Eltern-Login
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1 shrink-0 transition-colors"
              title="Schließen"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Schließen</span>
            </button>
          </div>

          {/* Compact Current Status Strip */}
          <div className="px-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-center gap-2">
              <span className="text-slate-500 text-[11px] font-semibold shrink-0">Status:</span>
              <span className="font-black text-slate-900 truncate">
                {currentUsername} ·{' '}
                {currentRole === 'admin'
                  ? 'Admin (Vollzugriff)'
                  : currentRole === 'kasse' || currentRole === 'kassenwart'
                  ? 'Kassenwart'
                  : currentRole === 'trainer'
                  ? 'Trainer'
                  : currentRole === 'mitglied'
                  ? currentAccountType === 'eltern'
                    ? 'Eltern-Login'
                    : currentAccountType === 'trainer'
                    ? 'Trainer-Login'
                    : currentAccountType === 'kasse'
                    ? 'Kassen-Login'
                    : 'Spieler-Login'
                  : 'Gast (Nur Lesen)'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentRole !== 'guest' && (
                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className="px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-bold flex items-center gap-1"
                  title="Abmelden und als Gast ansehen"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Abmelden</span>
                </button>
              )}
              <span
                className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap ${
                  currentRole === 'admin'
                    ? 'bg-red-100 text-red-800 border border-red-200'
                    : currentRole === 'kasse' || currentRole === 'kassenwart'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : currentRole === 'trainer'
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : currentRole === 'mitglied'
                    ? 'bg-sky-100 text-sky-800 border border-sky-200'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                {currentRole === 'admin'
                  ? 'Admin'
                  : currentRole === 'kasse' || currentRole === 'kassenwart'
                  ? 'Kasse'
                  : currentRole === 'trainer'
                  ? 'Trainer'
                  : currentRole === 'mitglied'
                  ? currentAccountType === 'eltern'
                    ? 'Eltern'
                    : currentAccountType === 'trainer'
                    ? 'Trainer'
                    : currentAccountType === 'kasse'
                    ? 'Kasse'
                    : 'Spieler'
                  : 'Gast'}
              </span>
            </div>
          </div>

          {/* Clean Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('login')}
              className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-red-600" />
              <span>Anmelden</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-sky-600" />
              <span>Login anfordern</span>
            </button>

            {((isMember && onChangeOwnMemberPassword) || (!isAdmin && onChangeMemberPasswordByCredentials)) && (
              <button
                type="button"
                onClick={() => setActiveTab('password')}
                className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'password'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span>Passwort ändern</span>
              </button>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'accounts'
                      ? 'bg-white text-slate-900 shadow-xs ring-2 ring-emerald-400'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Mitglieder ({managedMemberAccounts.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'requests'
                      ? 'bg-white text-amber-950 shadow-xs ring-2 ring-amber-400'
                      : pendingAccountsCount > 0
                      ? 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Login angefordert</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                      pendingAccountsCount > 0
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {pendingAccountsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('revisions');
                    void onRefreshRevisions?.();
                  }}
                  className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'revisions'
                      ? 'bg-white text-indigo-950 shadow-xs ring-2 ring-indigo-300'
                      : 'text-indigo-700 hover:text-indigo-950'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Revisionen ({revisions.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('log')}
                  className={`flex-1 py-2 px-2.5 rounded-lg font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'log'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-slate-600" />
                  <span>Protokoll ({activityLog.length})</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: Login Form + Clean Role List + Staff Passwords Pop-up Trigger */}
          {activeTab === 'login' && (
            <div className="space-y-4">
              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                {selectedRoleNotice && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                    Ausgewählt: <strong>{selectedRoleNotice}</strong> — bitte Passwort eingeben und auf <strong>Anmelden</strong> klicken.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Benutzername</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="off"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          setError(null);
                        }}
                        placeholder="Admin, Trainer, Kasse oder Name"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Passwort</label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        ref={passwordInputRef}
                        type={showInputPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setError(null);
                        }}
                        placeholder="Passwort eingeben"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-9 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 text-xs font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowInputPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
                        title={showInputPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                      >
                        {showInputPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-2 font-semibold">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="submit"
                    disabled={isVerifying}
                    className="flex-1 min-w-[140px] py-2.5 px-4 font-black text-white bg-red-600 hover:bg-red-500 active:scale-[0.99] rounded-xl shadow-xs transition-all text-xs disabled:opacity-60"
                  >
                    {isVerifying ? 'Prüfe...' : 'Anmelden'}
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2.5 px-4 font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition-all text-xs"
                  >
                    Abbrechen
                  </button>
                </div>
              </form>

              {((isMember && onChangeOwnMemberPassword) || (!isAdmin && onChangeMemberPasswordByCredentials)) && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('password')}
                    className="w-full p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 text-xs font-black flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        {isMember
                          ? `Mein Passwort selbst ändern (${currentUsername})`
                          : 'Mitglieder-Passwort selbst ändern'}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-amber-700 shrink-0" />
                  </button>
                </div>
              )}

              {/* Admin-Only Compact Button to open Staff Passwords Pop-up */}
              {isAdmin && (
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowStaffPasswordsPopup(true)}
                    className="w-full p-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-between gap-3 shadow-xs transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="truncate">
                        Admin / Trainer / Kasse Passwörter anzeigen &amp; ändern
                      </span>
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white/15 text-[10px] font-black whitespace-nowrap shrink-0 flex items-center gap-1">
                      <span>Öffnen</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </div>
              )}

              {/* Clean Role & Member Access Selector */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Zugang auswählen
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Rolle antippen → Passwort oben eingeben
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  {ROLE_META.map((roleItem) => {
                    const isSelected =
                      username.trim().toLowerCase() === roleItem.username.toLowerCase();
                    return (
                      <button
                        key={roleItem.id}
                        type="button"
                        onClick={() => handleSelectRoleForManualLogin(roleItem.username)}
                        className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 text-xs transition-all ${
                          roleItem.accentClass
                        } ${isSelected ? 'ring-2 ring-slate-900/25' : 'hover:brightness-95'}`}
                      >
                        <div className="min-w-0">
                          <strong className="block font-black truncate">{roleItem.title}</strong>
                          <span className="text-[11px] opacity-80 block truncate">
                            Benutzer: <strong>{roleItem.username}</strong>
                            {roleItem.altUsernames ? ` (${roleItem.altUsernames})` : ''}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] px-2.5 py-1 rounded-lg font-black whitespace-nowrap shrink-0 ${roleItem.badgeClass}`}
                        >
                          {isSelected ? 'Ausgewählt ✓' : roleItem.badgeLabel}
                        </span>
                      </button>
                    );
                  })}

                  {/* Spieler / Eltern / Trainer / Kasse Login anfordern */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('register')}
                    className="w-full px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100/80 border border-sky-200 text-left flex items-center justify-between gap-2 text-xs transition-colors"
                  >
                    <div className="min-w-0">
                      <strong className="text-sky-950 block font-black">
                        Spieler / Eltern / Trainer / Kasse · Login anfordern
                      </strong>
                      <span className="text-[11px] text-sky-800 block truncate">
                        Eigenen Zugang anfordern → mit Admin-Freigabe anmelden
                      </span>
                    </div>
                    <span className="text-[10px] bg-sky-600 text-white px-2.5 py-1 rounded-lg font-black whitespace-nowrap shrink-0 flex items-center gap-1">
                      <UserPlus className="w-3 h-3" />
                      <span>Login anfordern</span>
                    </span>
                  </button>

                  {/* Ohne Login (Gast - Nur Lesezugriff - nur anzeigen wenn noch nicht angemeldet) */}
                  {currentRole === 'guest' && (
                    <button
                      type="button"
                      onClick={handleGuestContinue}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <strong className="text-slate-900 block font-black">
                          Gast (Ohne Login · Nur Lesen)
                        </strong>
                        <span className="text-[11px] text-slate-600 block truncate">
                          Alle Seiten ansehen — keine Änderungen oder Einträge möglich
                        </span>
                      </div>
                      <span className="text-[10px] bg-slate-700 text-white px-2.5 py-1 rounded-lg font-black whitespace-nowrap shrink-0">
                        Als Gast weiter
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Spieler / Eltern / Trainer / Kasse Login anfordern (Self-Registration) */}
          {activeTab === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-sky-950 text-[11px] leading-relaxed">
                <strong>So funktioniert&apos;s:</strong> Spieler, Eltern, Trainer oder Kasse füllen das Formular aus und senden die Anfrage. Der Admin (Nihat) gibt den Login unter <strong>Login angefordert</strong> frei — danach erscheint sofort deine <strong>Login Bestätigung</strong>.
              </div>

              {loginConfirmedAccount && (
                <div className="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-600 text-white">
                      Login Bestätigung ✓
                    </span>
                    <span className="font-mono text-[11px] font-bold text-emerald-800">
                      @{loginConfirmedAccount.username}
                    </span>
                  </div>
                  <p className="text-xs font-black">
                    {loginConfirmedAccount.displayName} wurde soeben vom Admin freigegeben!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setUsername(loginConfirmedAccount.username);
                      setPassword('');
                      setActiveTab('login');
                      setTimeout(() => passwordInputRef.current?.focus(), 40);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-colors"
                  >
                    Jetzt als @{loginConfirmedAccount.username} anmelden ✓
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block font-bold text-slate-700">Ich bin (Rolle wählen):</label>
                  <span className="text-[10px] font-bold text-slate-500">
                    Spieler · Eltern · Trainer · Kasse
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRegType('spieler');
                      if (regLinkedPlayerId) handleSelectRegPlayer(regLinkedPlayerId, 'spieler');
                    }}
                    className={`min-h-[46px] py-2 px-2.5 rounded-xl border font-black transition-all flex flex-col items-center justify-center leading-tight ${
                      regType === 'spieler'
                        ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>⚽ Spieler</span>
                    <span className={`text-[9px] font-semibold mt-0.5 ${regType === 'spieler' ? 'text-sky-100' : 'text-slate-400'}`}>
                      Kader-Zugang
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegType('eltern');
                      if (regLinkedPlayerId) handleSelectRegPlayer(regLinkedPlayerId, 'eltern');
                    }}
                    className={`min-h-[46px] py-2 px-2.5 rounded-xl border font-black transition-all flex flex-col items-center justify-center leading-tight ${
                      regType === 'eltern'
                        ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>👪 Eltern</span>
                    <span className={`text-[9px] font-semibold mt-0.5 ${regType === 'eltern' ? 'text-violet-100' : 'text-slate-400'}`}>
                      Familien-Zugang
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegType('trainer');
                      setRegLinkedPlayerId('');
                      setRegSelectedPlayerBackup(null);
                    }}
                    className={`min-h-[46px] py-2 px-2.5 rounded-xl border font-black transition-all flex flex-col items-center justify-center leading-tight ${
                      regType === 'trainer'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>📋 Trainer</span>
                    <span className={`text-[9px] font-semibold mt-0.5 ${regType === 'trainer' ? 'text-amber-100' : 'text-slate-400'}`}>
                      Trainer-Zugang
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegType('kasse');
                      setRegLinkedPlayerId('');
                      setRegSelectedPlayerBackup(null);
                    }}
                    className={`min-h-[46px] py-2 px-2.5 rounded-xl border font-black transition-all flex flex-col items-center justify-center leading-tight ${
                      regType === 'kasse'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>💰 Kasse</span>
                    <span className={`text-[9px] font-semibold mt-0.5 ${regType === 'kasse' ? 'text-emerald-100' : 'text-slate-400'}`}>
                      Kassen-Zugang
                    </span>
                  </button>
                </div>
              </div>

              {(regType === 'spieler' || regType === 'eltern') && (activePlayers.length > 0 || Boolean(regLinkedPlayerId)) && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {regType === 'eltern'
                      ? 'Eigenes Kind im Kader auswählen *'
                      : 'Eigenen Namen im Kader auswählen *'}
                  </label>
                  <select
                    required
                    value={regLinkedPlayerId}
                    onChange={(e) => handleSelectRegPlayer(e.target.value, regType)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="">-- Spieler auswählen --</option>
                    {regLinkedPlayerId &&
                      !activePlayers.some((p) => p.id === regLinkedPlayerId) &&
                      regSelectedPlayerBackup && (
                        <option value={regLinkedPlayerId}>
                          #{regSelectedPlayerBackup.number} {regSelectedPlayerBackup.firstName}{' '}
                          {regSelectedPlayerBackup.lastName || ''}
                        </option>
                      )}
                    {activePlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.number} {p.firstName} {p.lastName || ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Anzeigename *</label>
                  <input
                    type="text"
                    required
                    value={regDisplayName}
                    onChange={(e) => setRegDisplayName(e.target.value)}
                    placeholder={
                      regType === 'eltern'
                        ? 'z.B. Eltern Theo'
                        : regType === 'trainer'
                        ? 'z.B. Trainer Max'
                        : regType === 'kasse'
                        ? 'z.B. Kassenwart Lisa'
                        : 'z.B. Furkan Y.'
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gewünschter Benutzername *</label>
                  <input
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder={
                      regType === 'trainer'
                        ? 'z.B. trainer.max'
                        : regType === 'kasse'
                        ? 'z.B. kasse.lisa'
                        : regType === 'eltern'
                        ? 'z.B. eltern.theo'
                        : 'z.B. furkan10'
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Eigenes Passwort wählen (min. 4 Zeichen) *</label>
                <div className="relative">
                  <input
                    type={regShowPw ? 'text' : 'password'}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Passwort festlegen"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 pr-9 py-2 text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setRegShowPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {regShowPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {regError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                  {regError}
                </div>
              )}

              {regSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{regSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs shadow-xs disabled:opacity-60"
                >
                  {isRegistering ? 'Wird gesendet...' : 'Login zur Freigabe anfordern ✓'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('login')}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Zurück</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2B (MEMBER OR CREDENTIAL LOOKUP): Own Password Change */}
          {((isMember && onChangeOwnMemberPassword) || (!isAdmin && onChangeMemberPasswordByCredentials)) &&
            activeTab === 'password' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setOwnPwError(null);
                  setOwnPwSuccess(null);
                  if (!isMember && !ownUsernameDraft.trim()) {
                    setOwnPwError('Bitte deinen Benutzernamen eingeben.');
                    return;
                  }
                  if (!ownCurrPw.trim()) {
                    setOwnPwError('Bitte dein aktuelles Passwort eingeben.');
                    return;
                  }
                  if (ownNewPw.trim().length < 4) {
                    setOwnPwError('Das neue Passwort muss mindestens 4 Zeichen lang sein.');
                    return;
                  }
                  if (ownNewPw.trim() !== ownConfirmPw.trim()) {
                    setOwnPwError('Die beiden neuen Passwörter stimmen nicht überein.');
                    return;
                  }
                  setIsChangingOwnPw(true);
                  try {
                    const res = isMember && onChangeOwnMemberPassword
                      ? await onChangeOwnMemberPassword(ownCurrPw.trim(), ownNewPw.trim())
                      : await onChangeMemberPasswordByCredentials!(
                          ownUsernameDraft.trim(),
                          ownCurrPw.trim(),
                          ownNewPw.trim()
                        );
                    if (res.ok) {
                      setOwnPwSuccess(
                        '✓ Dein neues Passwort wurde gespeichert! Du kannst dich ab sofort damit anmelden.'
                      );
                      setOwnCurrPw('');
                      setOwnNewPw('');
                      setOwnConfirmPw('');
                    } else {
                      setOwnPwError(res.error || 'Passwort konnte nicht geändert werden.');
                    }
                  } finally {
                    setIsChangingOwnPw(false);
                  }
                }}
                className="space-y-3.5 text-xs"
              >
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] leading-relaxed">
                  <strong>Eigenes Passwort ändern:</strong>{' '}
                  {isMember ? (
                    <>
                      Hier kannst du dein persönliches Passwort für <strong>{currentUsername}</strong> jederzeit ändern.
                    </>
                  ) : (
                    <>
                      Gib deinen persönlichen Benutzernamen und dein aktuelles Passwort ein, um direkt ein neues Passwort festzulegen.
                    </>
                  )}
                </div>

                {!isMember && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Benutzername *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="off"
                        value={ownUsernameDraft}
                        onChange={(e) => {
                          setOwnUsernameDraft(e.target.value);
                          setOwnPwError(null);
                        }}
                        placeholder="Dein persönlicher Benutzername"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-900"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Aktuelles Passwort *</label>
                  <input
                    type={ownShowPw ? 'text' : 'password'}
                    required
                    value={ownCurrPw}
                    onChange={(e) => {
                      setOwnCurrPw(e.target.value);
                      setOwnPwError(null);
                    }}
                    placeholder="Aktuelles Passwort eingeben"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Neues Passwort (min. 4 Zeichen) *</label>
                    <div className="relative">
                      <input
                        type={ownShowPw ? 'text' : 'password'}
                        required
                        value={ownNewPw}
                        onChange={(e) => {
                          setOwnNewPw(e.target.value);
                          setOwnPwError(null);
                        }}
                        placeholder="Neues Passwort"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 pr-9 py-2 text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setOwnShowPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {ownShowPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Neues Passwort wiederholen *</label>
                    <input
                      type={ownShowPw ? 'text' : 'password'}
                      required
                      value={ownConfirmPw}
                      onChange={(e) => {
                        setOwnConfirmPw(e.target.value);
                        setOwnPwError(null);
                      }}
                      placeholder="Passwort bestätigen"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>

                {ownPwError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                    {ownPwError}
                  </div>
                )}

                {ownPwSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{ownPwSuccess}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={isChangingOwnPw}
                    className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs shadow-xs disabled:opacity-60"
                  >
                    {isChangingOwnPw ? 'Speichert...' : 'Neues Passwort speichern ✓'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('login')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Zurück</span>
                  </button>
                </div>
              </form>
            )}

          {/* TAB 3A (ADMIN): Login angefordert — NUR offene Anfragen (wandern nach Freigeben automatisch in Mitglieder) */}
          {isAdmin && activeTab === 'requests' && (
            <div className="space-y-3.5 text-xs">
              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="text-slate-900 font-black">
                      Login angefordert ({pendingAccountsCount})
                    </strong>
                    {isFirebaseAdmin && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-black">
                        <Cloud className="w-3 h-3 text-emerald-700" />
                        <span>Cloud-Empfang aktiv ✓</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-600 block">
                    Alle neuen Anfragen über „Login anfordern“ erscheinen hier. Nach „Freigeben ✓“ wandern sie direkt in die Mitglieder-Liste.
                  </span>
                  {refreshStatusNotice && (
                    <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-black">
                      {refreshStatusNotice}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setAccountSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold text-[11px] whitespace-nowrap shrink-0 transition-colors"
                    title="Anfragen nach Datum sortieren"
                  >
                    {accountSortOrder === 'newest' ? 'Datum: Neueste ↓' : 'Datum: Älteste ↑'}
                  </button>
                  {onRefreshAccounts && (
                    <button
                      type="button"
                      disabled={isRefreshingAccounts}
                      onClick={async () => {
                        if (isRefreshingAccounts) return;
                        setIsRefreshingAccounts(true);
                        setRefreshStatusNotice(null);
                        try {
                          const result = await onRefreshAccounts();
                          if (result && typeof result === 'object') {
                            if (!result.cloudChecked) {
                              setRefreshStatusNotice(
                                result.signalDetected
                                  ? '🚨 Handy-Signal erkannt! Bitte unten "Mit Google verbinden" klicken, um die Anfrage abzuholen.'
                                  : `⚠️ Nur lokal geprüft (${result.pendingCount} offen) · Für Handy-Anfragen zuerst "Mit Google verbinden"`
                              );
                            } else {
                              setRefreshStatusNotice(
                                result.pendingCount > 0
                                  ? `✓ Cloud geprüft · ${result.pendingCount} offene Anfrage(n)`
                                  : '✓ Cloud aktuell · keine offenen Anfragen'
                              );
                            }
                          } else {
                            setRefreshStatusNotice('✓ Anfragen aktualisiert');
                          }
                        } finally {
                          setIsRefreshingAccounts(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-slate-800 font-black text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 shadow-2xs transition-colors"
                      title="Anfragen jetzt aktualisieren"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${isRefreshingAccounts ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingAccounts ? 'Aktualisiert...' : 'Aktualisieren'}</span>
                    </button>
                  )}
                </div>
              </div>

              {!isFirebaseAdmin && onConnectFirebaseAdmin && (
                <div
                  className={`p-3 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    pendingLoginSignalAtMs
                      ? 'bg-red-50 border-red-400 animate-pulse'
                      : 'bg-amber-50 border-amber-300'
                  }`}
                >
                  <div className={`min-w-0 text-[11px] ${pendingLoginSignalAtMs ? 'text-red-950' : 'text-amber-950'}`}>
                    <strong className="block font-black">
                      {pendingLoginSignalAtMs
                        ? '🚨 Neue Login-Anfrage vom Handy wartet in der Cloud!'
                        : 'Geräteübergreifende Cloud-Anfragen verbinden'}
                    </strong>
                    <span>
                      {pendingLoginSignalAtMs
                        ? 'Ein Mitglied hat gerade "Login anfordern" gesendet. Einmal Google-Admin verbinden, dann erscheint die Anfrage sofort hier.'
                        : 'Wenn Spieler/Eltern/Trainer vom Handy oder der geteilten URL eine Anfrage senden, einmal Google-Admin verbinden, um sie live zu empfangen.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onConnectFirebaseAdmin}
                    className={`px-3 py-1.5 rounded-xl text-white font-black text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      pendingLoginSignalAtMs
                        ? 'bg-red-600 hover:bg-red-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Mit Google verbinden</span>
                  </button>
                </div>
              )}

              <div className="max-h-[420px] overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {pendingMemberAccounts.length === 0 ? (
                  <div className="p-6 text-center space-y-2.5 text-slate-500">
                    <p className="font-semibold">
                      Aktuell keine offenen Anfragen unter &bdquo;Login angefordert&ldquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('accounts')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-black text-[11px] transition-colors"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Zur Mitglieder-Liste ({managedMemberAccounts.length})</span>
                    </button>
                  </div>
                ) : (
                  pendingMemberAccounts.map((acc) => {
                    const secret = memberCredentials[acc.id];
                    const isPwVisible = Boolean(revealedMemberPwIds[acc.id]);
                    return (
                      <div key={acc.id} className="p-3 space-y-2 bg-amber-50/70">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-black text-slate-900 text-xs">
                                {acc.displayName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                                @{acc.username}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                                  acc.accountType === 'eltern'
                                    ? 'bg-violet-100 text-violet-800'
                                    : acc.accountType === 'trainer'
                                    ? 'bg-amber-100 text-amber-800'
                                    : acc.accountType === 'kasse'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {acc.accountType === 'eltern'
                                  ? 'Eltern'
                                  : acc.accountType === 'trainer'
                                  ? 'Trainer'
                                  : acc.accountType === 'kasse'
                                  ? 'Kasse'
                                  : 'Spieler'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                Wartet auf Freigabe
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                              {acc.linkedPlayerName && (
                                <span>
                                  Spieler: <strong className="text-slate-700">{acc.linkedPlayerName}</strong>
                                </span>
                              )}
                              {acc.createdAtMs && (
                                <span>Angefordert: {formatLogTime(acc.createdAtMs)}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {onApproveMemberAccount && (
                              <button
                                type="button"
                                onClick={() => onApproveMemberAccount(acc.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center gap-1 shadow-2xs"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Freigeben</span>
                              </button>
                            )}
                            {onBlockMemberAccount && (
                              <button
                                type="button"
                                onClick={() => onBlockMemberAccount(acc.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold text-[11px] flex items-center gap-1"
                              >
                                <Ban className="w-3 h-3" />
                                <span>Sperren</span>
                              </button>
                            )}
                            {onDeleteMemberAccount && (
                              <button
                                type="button"
                                onClick={() => onDeleteMemberAccount(acc.id)}
                                className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600"
                                title="Anfrage löschen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {secret?.plainPassword && (
                          <div className="pt-1.5 border-t border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-slate-500">Gewähltes Passwort:</span>
                              <code className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-900 font-bold select-all">
                                {isPwVisible ? secret.plainPassword : '••••••••'}
                              </code>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedMemberPwIds((prev) => ({
                                    ...prev,
                                    [acc.id]: !prev[acc.id],
                                  }))
                                }
                                className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold flex items-center gap-1"
                              >
                                {isPwVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                <span>{isPwVisible ? 'Verbergen' : 'Anzeigen'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    `req-${acc.id}`,
                                    `Benutzer: ${acc.username} / Passwort: ${secret.plainPassword}`
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold flex items-center gap-1"
                              >
                                {copiedKey === `req-${acc.id}` ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Kopiert</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Kopieren</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3B (ADMIN): Mitglieder-Liste (Freigegebene & gesperrte Konten / Passwörter einsehen) */}
          {isAdmin && activeTab === 'accounts' && (
            <div className="space-y-3.5 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="text-slate-900 font-black">
                      Mitglieder-Liste ({managedMemberAccounts.length}) &amp; Passwörter
                    </strong>
                    {isFirebaseAdmin && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-black">
                        <Cloud className="w-3 h-3 text-emerald-700" />
                        <span>Cloud-Empfang aktiv ✓</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-600 block">
                    Hier erscheinen alle freigegebenen (und gesperrten) persönlichen Logins. Neue Anfragen findest du unter „Login angefordert“.
                  </span>
                  {refreshStatusNotice && (
                    <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-black">
                      {refreshStatusNotice}
                    </span>
                  )}
                </div>
                {onRefreshAccounts && (
                  <button
                    type="button"
                    disabled={isRefreshingAccounts}
                    onClick={async () => {
                      if (isRefreshingAccounts) return;
                      setIsRefreshingAccounts(true);
                      setRefreshStatusNotice(null);
                      try {
                        const result = await onRefreshAccounts();
                        if (result && typeof result === 'object') {
                          if (!result.cloudChecked) {
                            setRefreshStatusNotice(
                              result.signalDetected
                                ? '🚨 Handy-Signal erkannt! Bitte unten "Mit Google verbinden" klicken, um die Anfrage abzuholen.'
                                : `⚠️ Nur lokal geprüft (${result.pendingCount} offen) · Für Handy-Anfragen zuerst "Mit Google verbinden"`
                            );
                          } else {
                            setRefreshStatusNotice(
                              result.pendingCount > 0
                                ? `✓ Cloud geprüft · ${result.pendingCount} offene Anfrage(n)`
                                : `✓ Cloud aktuell · ${result.totalCount} Konten geladen`
                            );
                          }
                        } else {
                          setRefreshStatusNotice('✓ Zugänge aktualisiert');
                        }
                      } finally {
                        setIsRefreshingAccounts(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-slate-800 font-black text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 shadow-2xs transition-colors"
                    title="Anfragen jetzt aktualisieren"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${isRefreshingAccounts ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingAccounts ? 'Aktualisiert...' : 'Aktualisieren'}</span>
                  </button>
                )}
              </div>

              {pendingAccountsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="w-full p-2.5 rounded-2xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-black text-xs flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      {pendingAccountsCount} offene Anfrage(n) warten unter „Login angefordert“
                    </span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-[10px] font-black shrink-0">
                    Jetzt prüfen →
                  </span>
                </button>
              )}

              {!isFirebaseAdmin && onConnectFirebaseAdmin && (
                <div
                  className={`p-3 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    pendingLoginSignalAtMs
                      ? 'bg-red-50 border-red-400 animate-pulse'
                      : 'bg-amber-50 border-amber-300'
                  }`}
                >
                  <div className={`min-w-0 text-[11px] ${pendingLoginSignalAtMs ? 'text-red-950' : 'text-amber-950'}`}>
                    <strong className="block font-black">
                      {pendingLoginSignalAtMs
                        ? '🚨 Neue Login-Anfrage vom Handy wartet in der Cloud!'
                        : 'Geräteübergreifende Cloud-Anfragen verbinden'}
                    </strong>
                    <span>
                      {pendingLoginSignalAtMs
                        ? 'Ein Mitglied hat gerade "Login anfordern" gesendet. Einmal Google-Admin verbinden, dann erscheint die Anfrage sofort hier.'
                        : 'Wenn Spieler/Eltern/Trainer vom Handy oder der geteilten URL eine Anfrage senden, einmal Google-Admin verbinden, um sie live zu empfangen.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onConnectFirebaseAdmin}
                    className={`px-3 py-1.5 rounded-xl text-white font-black text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      pendingLoginSignalAtMs
                        ? 'bg-red-600 hover:bg-red-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Mit Google verbinden</span>
                  </button>
                </div>
              )}
              {onAdminCreateMemberAccount && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdminCreateForm((v) => !v)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-sky-100/60 transition-colors"
                  >
                    <strong className="text-sky-950 font-black flex items-center gap-1.5 text-xs">
                      <UserPlus className="w-4 h-4 text-sky-700 shrink-0" />
                      <span>Neuen Zugang (Spieler/Eltern/Trainer/Kasse) direkt anlegen</span>
                    </strong>
                    <ChevronRight
                      className={`w-4 h-4 text-sky-700 shrink-0 transition-transform ${
                        showAdminCreateForm ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {showAdminCreateForm && (
                    <form
                      onSubmit={handleAdminCreateSubmit}
                      className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-sky-200/80"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <span className="text-[11px] font-bold text-sky-900">Kontotyp:</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              { key: 'spieler', label: 'Spieler', active: 'bg-sky-600 text-white border-sky-600' },
                              { key: 'eltern', label: 'Eltern', active: 'bg-violet-600 text-white border-violet-600' },
                              { key: 'trainer', label: 'Trainer', active: 'bg-amber-600 text-white border-amber-600' },
                              { key: 'kasse', label: 'Kasse', active: 'bg-emerald-600 text-white border-emerald-600' },
                            ] as const
                          ).map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                setAdminNewType(item.key);
                                if (item.key === 'spieler' || item.key === 'eltern') {
                                  if (adminNewPlayerId) handleSelectAdminNewPlayer(adminNewPlayerId, item.key);
                                } else {
                                  setAdminNewPlayerId('');
                                }
                              }}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                                adminNewType === item.key
                                  ? item.active
                                  : 'bg-white text-slate-600 border-slate-200'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(adminNewType === 'spieler' || adminNewType === 'eltern') && (
                          <select
                            value={adminNewPlayerId}
                            onChange={(e) => handleSelectAdminNewPlayer(e.target.value, adminNewType)}
                            className="bg-white border border-sky-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-900"
                          >
                            <option value="">-- Optional: Spieler aus Kader wählen --</option>
                            {activePlayers.map((p) => (
                              <option key={p.id} value={p.id}>
                                #{p.number} {p.firstName} {p.lastName || ''}
                              </option>
                            ))}
                          </select>
                        )}

                        <input
                          type="text"
                          value={adminNewDisplayName}
                          onChange={(e) => setAdminNewDisplayName(e.target.value)}
                          placeholder={
                            adminNewType === 'trainer'
                              ? 'Anzeigename (z.B. Trainer Max)'
                              : adminNewType === 'kasse'
                              ? 'Anzeigename (z.B. Kassenwart Lisa)'
                              : 'Anzeigename (z.B. Eltern Theo)'
                          }
                          className="bg-white border border-sky-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900"
                        />

                        <input
                          type="text"
                          value={adminNewUsername}
                          onChange={(e) => setAdminNewUsername(e.target.value)}
                          placeholder={
                            adminNewType === 'trainer'
                              ? 'Benutzername (z.B. trainer.max)'
                              : adminNewType === 'kasse'
                              ? 'Benutzername (z.B. kasse.lisa)'
                              : 'Benutzername (z.B. eltern.theo)'
                          }
                          className="bg-white border border-sky-200 rounded-xl px-2.5 py-1.5 text-xs font-mono text-slate-900"
                        />

                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={adminNewPassword}
                            onChange={(e) => setAdminNewPassword(e.target.value)}
                            placeholder="Passwort"
                            className="flex-1 bg-white border border-sky-200 rounded-xl px-2.5 py-1.5 text-xs font-mono text-slate-900"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-[11px] whitespace-nowrap"
                          >
                            + Freigeben
                          </button>
                        </div>
                      </div>

                      {adminCreateMsg && (
                        <div className="text-[11px] font-bold text-sky-900 bg-white/80 px-2.5 py-1.5 rounded-lg border border-sky-200">
                          {adminCreateMsg}
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={adminAccountSearch}
                    onChange={(e) => setAdminAccountSearch(e.target.value)}
                    placeholder="Mitglied suchen (Name, Benutzername, Rolle)..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAccountSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-[11px] whitespace-nowrap shrink-0 transition-colors"
                  title="Login-Freigaben nach Datum sortieren"
                >
                  {accountSortOrder === 'newest' ? 'Datum: Neueste ↓' : 'Datum: Älteste ↑'}
                </button>
              </div>

              <div className="max-h-[420px] overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {sortedMemberAccounts.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">
                    Noch keine freigegebenen Mitglieder vorhanden. Offene Anfragen (&bdquo;Login anfordern&ldquo;) findest du im Tab &bdquo;Login angefordert&ldquo;.
                  </div>
                ) : (
                  sortedMemberAccounts.map((acc) => {
                    const isPending = acc.status === 'pending';
                    const isBlocked = acc.status === 'blocked';
                    const isResetting = resettingAccountId === acc.id;

                    return (
                      <div
                        key={acc.id}
                        className={`p-3 space-y-2 ${
                          isPending
                            ? 'bg-amber-50/70'
                            : isBlocked
                            ? 'bg-rose-50/40'
                            : 'bg-white'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-black text-slate-900 text-xs">
                                {acc.displayName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                                @{acc.username}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                                  acc.accountType === 'eltern'
                                    ? 'bg-violet-100 text-violet-800'
                                    : acc.accountType === 'trainer'
                                    ? 'bg-amber-100 text-amber-800'
                                    : acc.accountType === 'kasse'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {acc.accountType === 'eltern'
                                  ? 'Eltern'
                                  : acc.accountType === 'trainer'
                                  ? 'Trainer'
                                  : acc.accountType === 'kasse'
                                  ? 'Kasse'
                                  : 'Spieler'}
                              </span>
                              {isPending && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  Wartet auf Freigabe
                                </span>
                              )}
                              {acc.status === 'approved' && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black inline-flex items-center gap-1">
                                  <ShieldCheck className="w-3 h-3" />
                                  Freigegeben
                                </span>
                              )}
                              {isBlocked && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-black inline-flex items-center gap-1">
                                  <Ban className="w-3 h-3" />
                                  Gesperrt
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                              {acc.linkedPlayerName && (
                                <span>
                                  Spieler: <strong className="text-slate-700">{acc.linkedPlayerName}</strong>
                                </span>
                              )}
                              {acc.approvedAtMs ? (
                                <span>Freigegeben: {formatLogTime(acc.approvedAtMs)}</span>
                              ) : acc.createdAtMs ? (
                                <span>Erstellt: {formatLogTime(acc.createdAtMs)}</span>
                              ) : null}
                              <span>
                                Logins: <strong className="text-slate-700">{acc.loginCount || 0}×</strong>
                              </span>
                              {acc.lastLoginMs && <span>Zuletzt: {formatLogTime(acc.lastLoginMs)}</span>}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {acc.status !== 'approved' && onApproveMemberAccount && (
                              <button
                                type="button"
                                onClick={() => onApproveMemberAccount(acc.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center gap-1 shadow-2xs"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Freigeben</span>
                              </button>
                            )}

                            {acc.status !== 'blocked' && onBlockMemberAccount && (
                              <button
                                type="button"
                                onClick={() => onBlockMemberAccount(acc.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold text-[11px] flex items-center gap-1"
                              >
                                <Ban className="w-3 h-3" />
                                <span>Sperren</span>
                              </button>
                            )}

                            {onResetMemberPassword && (
                              <button
                                type="button"
                                onClick={() => {
                                  setResettingAccountId(isResetting ? null : acc.id);
                                  setResetPasswordDraft('');
                                }}
                                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700"
                                title="Neues Passwort setzen"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {onDeleteMemberAccount && (
                              <button
                                type="button"
                                onClick={() => onDeleteMemberAccount(acc.id)}
                                className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600"
                                title="Login endgültig löschen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {(() => {
                          const secret = memberCredentials[acc.id];
                          const isPwVisible = Boolean(revealedMemberPwIds[acc.id]);
                          return (
                            <div className="pt-1.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-slate-500">Aktuelles Passwort:</span>
                                {secret?.plainPassword ? (
                                  <>
                                    <code className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-slate-900 font-bold select-all">
                                      {isPwVisible ? secret.plainPassword : '••••••••'}
                                    </code>
                                    {secret.changedByMember && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                                        Selbst geändert
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-slate-400 italic">
                                    Noch nicht hinterlegt (über 🔑 neu setzen)
                                  </span>
                                )}
                              </div>

                              {secret?.plainPassword && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedMemberPwIds((prev) => ({
                                        ...prev,
                                        [acc.id]: !prev[acc.id],
                                      }))
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold flex items-center gap-1"
                                    title={isPwVisible ? 'Passwort verbergen' : 'Passwort anzeigen'}
                                  >
                                    {isPwVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                    <span>{isPwVisible ? 'Verbergen' : 'Anzeigen'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(
                                        `member-${acc.id}`,
                                        `Benutzer: ${acc.username} / Passwort: ${secret.plainPassword}`
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold flex items-center gap-1"
                                    title="Zugangsdaten kopieren"
                                  >
                                    {copiedKey === `member-${acc.id}` ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span>Kopiert</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Kopieren</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {isResetting && (
                          <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                            <input
                              type="text"
                              value={resetPasswordDraft}
                              onChange={(e) => setResetPasswordDraft(e.target.value)}
                              placeholder={`Neues Passwort für @${acc.username} (min. 4 Zeichen)`}
                              className="flex-1 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (resetPasswordDraft.trim().length < 4) return;
                                await onResetMemberPassword?.(acc.id, resetPasswordDraft.trim());
                                setResettingAccountId(null);
                                setResetPasswordDraft('');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-[11px]"
                            >
                              Passwort speichern
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 4 (ADMIN): Activity / Change Audit Log + Point-in-Time Restore */}
          {isAdmin && activeTab === 'log' && (() => {
            const restorePlan =
              selectedLogEntry && onAnalyzeProtokollRestore
                ? onAnalyzeProtokollRestore(selectedLogEntry)
                : null;

            return (
              <div className="space-y-3 text-xs">
                <div className="p-2.5 rounded-xl bg-indigo-50/80 border border-indigo-200 text-indigo-950 text-[11px] font-medium flex items-center justify-between gap-2">
                  <span>
                    Tipp: Auf einen Protokoll-Eintrag klicken, um die App genau auf diesen Zeitpunkt wiederherzustellen.
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Protokoll durchsuchen (Name, Bereich, Änderung)..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>

                  {onClearActivityLog && activityLog.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearActivityLog}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Liste leeren</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Alle' },
                      { id: 'admin', label: 'Admin' },
                      { id: 'kasse', label: 'Kassenwart' },
                      { id: 'trainer', label: 'Trainer' },
                      { id: 'guest', label: 'Spieler / Eltern' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLogRoleFilter(item.id)}
                      className={`px-2.5 py-1 rounded-xl font-bold text-[11px] border transition-colors ${
                        logRoleFilter === item.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Inline Protokoll Restore Preview Card */}
                {selectedLogEntry && onRestoreFromProtokoll && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-2.5 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                          Gewählter Protokoll-Zeitpunkt
                        </div>
                        <p className="text-xs font-black text-slate-900 mt-0.5">
                          {formatRevisionDateTime(Date.parse(selectedLogEntry.timestamp) || Date.now())} ·{' '}
                          {selectedLogEntry.actorName}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-700 mt-0.5">
                          {selectedLogEntry.area}: {selectedLogEntry.action}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedLogEntry(null)}
                        className="p-1 rounded-lg text-amber-700 hover:bg-amber-100"
                        title="Auswahl aufheben"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {restorePlan && (
                      <div className="p-2.5 rounded-xl bg-white border border-amber-200 space-y-1 text-[11px]">
                        {restorePlan.method === 'revision_snapshot' && restorePlan.matchedRevision ? (
                          <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>
                              Passende Speicher-Revision wird geladen: {restorePlan.matchedRevision.summary}
                            </span>
                          </div>
                        ) : restorePlan.revertedActions.length > 0 ? (
                          <div className="space-y-1">
                            <div className="font-bold text-slate-800">
                              Folgende spätere Änderungen werden rückgängig gemacht:
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-700 max-h-24 overflow-y-auto">
                              {restorePlan.revertedActions.map((act, i) => (
                                <li key={i}>{act}</li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <div className="text-slate-600 font-semibold">
                            Spätere Protokoll-Einträge nach diesem Zeitpunkt werden bereinigt (aktueller Stand wird vorab als Sicherung gespeichert).
                          </div>
                        )}
                        {restorePlan.unreversibleNotes.length > 0 && (
                          <div className="text-[10.5px] text-amber-800 pt-1 border-t border-amber-100 flex items-start gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              Hinweis: {restorePlan.unreversibleNotes.length} spätere Protokoll-Aktion(en) ohne eigene Speicher-Revision (z. B. {restorePlan.unreversibleNotes[0]}).
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedLogEntry(null)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[11px]"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        disabled={isRestoringRevision}
                        onClick={async () => {
                          await onRestoreFromProtokoll(selectedLogEntry);
                          setSelectedLogEntry(null);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-[11px] flex items-center gap-1.5 shadow-xs disabled:opacity-60"
                      >
                        {isRestoringRevision ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Auf diesen Stand wiederherstellen</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="max-h-[320px] overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {filteredLog.length === 0 ? (
                    <div className="p-8 text-center text-slate-400">
                      Noch keine protokollierten Anmeldungen oder Änderungen für diesen Filter vorhanden.
                    </div>
                  ) : (
                    filteredLog.map((entry) => {
                      const roleTagClass =
                        entry.actorRole === 'admin'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : entry.actorRole === 'kasse' || entry.actorRole === 'kassenwart'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : entry.actorRole === 'trainer'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : entry.actorRole === 'mitglied'
                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200';
                      const isSelected = selectedLogEntry?.id === entry.id;

                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() =>
                            setSelectedLogEntry((prev) => (prev?.id === entry.id ? null : entry))
                          }
                          className={`w-full text-left p-3 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                            isSelected
                              ? 'bg-amber-50/90 ring-1 ring-inset ring-amber-300'
                              : 'bg-white hover:bg-slate-50/80'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${roleTagClass}`}>
                                {getRoleDisplay(entry.actorRole)} · {entry.actorName}
                              </span>
                              <span className="text-[11px] font-bold text-slate-500">· {entry.area}</span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900 leading-snug">
                              {entry.action}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                              {formatLogTime(entry.timestamp)}
                            </span>
                            {onRestoreFromProtokoll && (
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black border whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-red-600 text-white border-red-600'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {isSelected ? 'Gewählt ✓' : 'Wählen ↩'}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB 5 (ADMIN): Save Revisions & Instant Snapshot Restore */}
          {isAdmin && activeTab === 'revisions' && (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-indigo-50/80 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-black text-indigo-950 text-xs flex items-center gap-1.5">
                    <Save className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Automatische Speicher-Revisionen</span>
                  </div>
                  <p className="text-[11px] text-indigo-900">
                    Bei jedem Klick auf <strong>Speichern</strong> oder <strong>Für alle live veröffentlichen</strong> wird ein Stand mit Datum, Uhrzeit, Benutzer &amp; Änderungen gesichert. Zum Prüfen &amp; Wiederherstellen einfach anklicken.
                  </p>
                </div>

                {onRefreshRevisions && (
                  <button
                    type="button"
                    onClick={() => void onRefreshRevisions()}
                    disabled={isLoadingRevisions}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-bold text-[11px] flex items-center gap-1.5 shrink-0 self-start sm:self-center disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRevisions ? 'animate-spin' : ''}`} />
                    <span>Aktualisieren</span>
                  </button>
                )}
              </div>

              {revisions.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border border-slate-200 rounded-2xl bg-slate-50">
                  Noch keine Speicher-Revisionen vorhanden. Sobald auf „Speichern“ geklickt wird, erscheint hier der erste Stand.
                </div>
              ) : (
                <div className="max-h-[380px] overflow-y-auto space-y-2 pr-0.5">
                  {revisions.map((rev, idx) => {
                    const isExpanded = selectedRevisionId === rev.id || (selectedRevisionId === null && idx === 0);
                    const isConfirming = confirmRestoreRevisionId === rev.id;
                    const typeBadge =
                      rev.saveType === 'cloud_publish'
                        ? { label: 'Live veröffentlicht', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                        : rev.saveType === 'pre_restore'
                        ? { label: 'Sicherung vor Rücksetzung', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                        : rev.saveType === 'auto_checkpoint'
                        ? { label: 'Auto-Checkpoint', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
                        : { label: 'Speichern', cls: 'bg-red-50 text-red-800 border-red-200' };

                    return (
                      <div
                        key={rev.id}
                        className={`rounded-2xl border transition-all overflow-hidden ${
                          isExpanded
                            ? 'bg-white border-indigo-300 shadow-xs ring-1 ring-indigo-200'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRevisionId((prev) => (prev === rev.id ? '' : rev.id));
                            setConfirmRestoreRevisionId(null);
                          }}
                          className="w-full text-left p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-mono font-bold">
                                {formatRevisionDateTime(rev.savedAtMs)}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${typeBadge.cls}`}>
                                {typeBadge.label}
                              </span>
                              <span className="text-[11px] font-black text-slate-800">
                                {rev.savedByName}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-slate-900 leading-snug">
                              {rev.summary || 'Stand gespeichert'}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 text-[10.5px] font-semibold text-slate-500">
                            {rev.statsPreview && (
                              <span className="hidden sm:inline whitespace-nowrap">
                                {rev.statsPreview.playersCount} Sp. · {rev.statsPreview.eventsCount} Term. ·{' '}
                                {rev.statsPreview.transactionsCount} Kasse
                              </span>
                            )}
                            <ChevronRight
                              className={`w-4 h-4 text-slate-400 transition-transform ${
                                isExpanded ? 'rotate-90 text-indigo-600' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-3 pb-3 pt-2 border-t border-slate-100 bg-slate-50/70 space-y-2.5">
                            {rev.changes && rev.changes.length > 0 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                  Änderungen in diesem Stand ({rev.changes.length}):
                                </div>
                                <ul className="space-y-1 max-h-36 overflow-y-auto bg-white border border-slate-200 rounded-xl p-2 text-[11px] text-slate-800">
                                  {rev.changes.map((c, cIdx) => (
                                    <li key={cIdx} className="leading-snug flex items-start gap-1.5">
                                      <span className="text-indigo-500 font-black mt-0.2">•</span>
                                      <span>{c}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {isConfirming ? (
                              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-amber-950">
                                  Wirklich auf Stand vom <strong>{formatRevisionDateTime(rev.savedAtMs)}</strong> zurücksetzen? (Aktueller Stand wird vorher gesichert.)
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRestoreRevisionId(null)}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-[11px]"
                                  >
                                    Abbrechen
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRestoringRevision}
                                    onClick={async () => {
                                      await onRestoreRevision?.(rev);
                                      setConfirmRestoreRevisionId(null);
                                    }}
                                    className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black text-[11px] flex items-center gap-1 disabled:opacity-60"
                                  >
                                    {isRestoringRevision ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <RotateCcw className="w-3 h-3" />
                                    )}
                                    <span>Ja, wiederherstellen</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {onDeleteRevision && (
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteRevision(rev.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-500 hover:text-rose-700 text-[11px] font-bold flex items-center gap-1 transition-colors"
                                    title="Diese Revision aus dem Verlauf entfernen"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Löschen</span>
                                  </button>
                                )}

                                {onRestoreRevision && (
                                  <button
                                    type="button"
                                    disabled={isRestoringRevision}
                                    onClick={() => setConfirmRestoreRevisionId(rev.id)}
                                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black flex items-center gap-1.5 shadow-xs transition-colors ml-auto disabled:opacity-60"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Diesen Stand wiederherstellen</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned Footer with Clear Schließen / Abbrechen Button */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0 text-xs">
          <span className="text-[11px] text-slate-500 font-medium truncate">
            TG Hilgen 04 C1-Jugend · Zugangsverwaltung
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-black text-xs transition-colors shrink-0"
          >
            Schließen
          </button>
        </div>
      </div>

      {/* Pop-up Sub-Modal for Admin / Trainer / Kasse Passwords */}
      {isAdmin && showStaffPasswordsPopup && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowStaffPasswordsPopup(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <KeyRound className="w-4 h-4 text-red-600 shrink-0" />
                <h3 className="text-sm font-black text-slate-900 truncate">
                  Team-Leitung Passwörter (Admin / Trainer / Kasse)
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-[11px] flex items-center gap-1"
                >
                  {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasswords ? 'Verbergen' : 'Anzeigen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowStaffPasswordsPopup(false)}
                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                  title="Schließen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5 text-xs">
              <p className="text-[11px] text-slate-500">
                Über das Stift-Symbol kannst du jedes Passwort für Admin, Trainer oder Kassenwart direkt anpassen.
              </p>

              {passwordEditError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                  {passwordEditError}
                </div>
              )}

              {ROLE_META.map((cred) => {
                const currentPass = rolePasswords[cred.id] || DEFAULT_ROLE_PASSWORDS[cred.id];
                const isEditingThis = editingRole === cred.id;

                return (
                  <div
                    key={cred.id}
                    className={`p-3 rounded-2xl border space-y-2 ${cred.accentClass}`}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="min-w-0">
                        <strong className="font-black block text-xs">{cred.title}</strong>
                        <span className="text-[11px] opacity-85 block">{cred.roleHint}</span>
                        {cred.altUsernames && (
                          <span className="text-[10px] opacity-75 block mt-0.5">
                            Alias-Namen: {cred.altUsernames}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="bg-white/95 border border-slate-200 rounded-xl px-2.5 py-1.5 flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-slate-500 font-sans font-semibold">User:</span>
                          <strong className="text-slate-900 select-all">{cred.username}</strong>
                          <span className="text-slate-300">|</span>
                          <span className="text-slate-500 font-sans font-semibold">PW:</span>
                          <strong className="text-slate-900 select-all">
                            {showPasswords ? currentPass : '••••••••'}
                          </strong>
                        </div>

                        {onUpdateRolePassword && (
                          <button
                            type="button"
                            onClick={() =>
                              isEditingThis ? setEditingRole(null) : startEditingPassword(cred.id)
                            }
                            className="p-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 transition-colors"
                            title={`Passwort für ${cred.username} ändern`}
                          >
                            <Pencil className="w-3.5 h-3.5 text-red-600" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              cred.id,
                              `Benutzer: ${cred.username} / Passwort: ${currentPass}`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-[11px] flex items-center gap-1 whitespace-nowrap"
                          title="Benutzername und Passwort kopieren"
                        >
                          {copiedKey === cred.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Kopiert</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-600" />
                              <span>Kopieren</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isEditingThis && (
                      <div className="pt-2 border-t border-black/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={draftNewPassword}
                          onChange={(e) => {
                            setDraftNewPassword(e.target.value);
                            setPasswordEditError(null);
                          }}
                          placeholder={`Neues Passwort für ${cred.username}`}
                          className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSaveEditedPassword(cred.id)}
                            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Speichern</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRole(null);
                              setPasswordEditError(null);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[11px]"
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowStaffPasswordsPopup(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
