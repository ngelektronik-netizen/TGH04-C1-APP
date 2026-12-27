import React, { useState, useMemo } from 'react';
import {
  PlayerContributionRecord,
  KassenTransaction,
  UserRole,
  Player,
  TeamOfficial,
  UiCustomListOrders,
  KasseSubTabKey,
} from '../types/football';
import { KASSEN_MONTHS } from '../data/initialData';
import {
  Wallet,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Lock,
  X,
  Edit2,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Save,
  Check,
  FileSpreadsheet,
  Download,
  Copy,
  SlidersHorizontal,
  BookOpen,
} from 'lucide-react';
import { SubPageTabBar, resolveSubPageTabOrder } from './SubPageTabBar';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

import { formatCurrency, parseCurrencyInput } from '../utils/formatCurrency';
import {
  DEFAULT_MONTHLY_CONTRIBUTION,
  formatFeeLabel,
  formatFeeNumber,
  formatFeeShort,
  getThreeMonthOverdueMonths,
  normalizeContributionAmount,
} from '../utils/kasseFee';

interface MannschaftskasseViewProps {
  contributions: PlayerContributionRecord[];
  transactions: KassenTransaction[];
  userRole: UserRole;
  onTogglePayment: (playerId: string, monthKey: string) => void;
  onAddTransaction: (transaction: Omit<KassenTransaction, 'id'>) => void;
  onEditTransaction: (transaction: KassenTransaction) => void;
  onDeleteTransaction: (id: string) => void;
  players?: Player[];
  officials?: TeamOfficial[];
  onAddOfficial?: (official: Omit<TeamOfficial, 'id'>) => void;
  onUpdateOfficial?: (official: TeamOfficial) => void;
  onDeleteOfficial?: (id: string) => void;
  onDeleteContributionRow?: (playerId: string) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  monthlyFeeAmount?: number;
  onUpdateMonthlyFeeAmount?: (amount: number) => void;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
}

interface ReportLedgerEntry {
  id: string;
  date: string;
  sortOrder: number;
  kind: 'einnahme' | 'ausgabe' | 'beitrag' | 'korrektur';
  title: string;
  subtitle?: string;
  category: string;
  recordedBy: string;
  incomeAmount: number;
  expenseAmount: number;
  runningBalance: number;
  rawTx?: KassenTransaction;
}

export const MannschaftskasseView: React.FC<MannschaftskasseViewProps> = ({
  contributions,
  transactions,
  userRole,
  onTogglePayment,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
  players,
  officials = [],
  onAddOfficial,
  onUpdateOfficial,
  onDeleteOfficial,
  onDeleteContributionRow,
  onManualSave,
  isManualSavedSuccess,
  monthlyFeeAmount = DEFAULT_MONTHLY_CONTRIBUTION,
  onUpdateMonthlyFeeAmount,
  listOrders,
  onUpdateListOrders,
}) => {
  const monthlyFee = normalizeContributionAmount(monthlyFeeAmount);
  const feeLabel = formatFeeLabel(monthlyFee);
  const feeShort = formatFeeShort(monthlyFee);
  const isAdminFull = userRole === 'admin';
  const isKassenwartRole = userRole === 'kasse' || userRole === 'kassenwart';
  const canAddEntries = isAdminFull || isKassenwartRole;
  const canEdit = isAdminFull || isKassenwartRole;
  const canReorderTabs =
    (userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer') &&
    Boolean(onUpdateListOrders);
  const [activeTab, setActiveTab] = useState<KasseSubTabKey>(() =>
    resolveSubPageTabOrder(listOrders?.kasseTabOrder, [
      'beitraege',
      'kassenbuch',
      'kassenbericht',
    ])[0]
  );
  const [isAddTxModalOpen, setIsAddTxModalOpen] = useState(false);
  const [isQuickContribModalOpen, setIsQuickContribModalOpen] = useState(false);

  // Filter out any contributions that are not in active players or deleted
  const filteredContributions = useMemo(() => {
    return contributions.filter((c) => {
      if (!c) return false;
      if (players && players.length > 0) {
        const found = players.some(
          (p) =>
            p.id === c.playerId ||
            p.firstName.toLowerCase().trim() === String(c.playerName || '').toLowerCase().trim()
        );
        if (!found) return false;
      }
      return true;
    });
  }, [contributions, players]);

  const kassenwarte = useMemo(
    () => officials.filter((o) => o.role.toLowerCase().includes('kassenwart')),
    [officials]
  );
  const primaryKassenwart = kassenwarte[0];

  const [quickPlayerId, setQuickPlayerId] = useState<string>(filteredContributions[0]?.playerId || '');
  const [quickMonthKey, setQuickMonthKey] = useState<string>('2026-10');
  const [editingTx, setEditingTx] = useState<KassenTransaction | null>(null);
  const [editAmountInput, setEditAmountInput] = useState<string>('0,00');
  const [editFormError, setEditFormError] = useState<string | null>(null);
  const [addFormError, setAddFormError] = useState<string | null>(null);
  const [deletingTx, setDeletingTx] = useState<KassenTransaction | null>(null);

  // Kassenwart & Zahlungsdaten Edit Modal
  const [editingKassenwart, setEditingKassenwart] = useState<TeamOfficial | null>(null);
  const [isAddKassenwartMode, setIsAddKassenwartMode] = useState(false);
  const [kwName, setKwName] = useState('');
  const [kwPhone, setKwPhone] = useState('');
  const [kwPaypal, setKwPaypal] = useState('');
  const [kwIban, setKwIban] = useState('');
  const [kwEmail, setKwEmail] = useState('');

  // Exact balance adjustment modal
  const [isExactBalanceModalOpen, setIsExactBalanceModalOpen] = useState(false);
  const [exactBalanceInput, setExactBalanceInput] = useState('1153,48');

  // Monthly contribution rate adjustment modal (Admin)
  const [isFeeRateModalOpen, setIsFeeRateModalOpen] = useState(false);
  const [feeRateInput, setFeeRateInput] = useState<string>(formatFeeNumber(monthlyFee));
  const [feeRateError, setFeeRateError] = useState<string | null>(null);

  // New Transaction form state
  const [txTitle, setTxTitle] = useState('');
  const [txType, setTxType] = useState<'einnahme' | 'ausgabe'>('ausgabe');
  const [txAmount, setTxAmount] = useState<string | number>('25,00');
  const [txCategory, setTxCategory] = useState<KassenTransaction['category']>('Obst & Verpflegung');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);

  // Search / Filter for Kassenbuch & Kassenbericht
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'alle' | 'einnahme' | 'ausgabe'>('alle');
  const [reportFilter, setReportFilter] = useState<'alle' | 'einnahme' | 'ausgabe' | 'beitrag' | 'korrektur'>('alle');
  const [reportSearch, setReportSearch] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Automatic calculation: Beiträge aus Matrix fließen direkt in den Kassenstand ein!
  const currentMonthKey = '2026-10';
  const {
    totalPaidMonthsCount,
    contributionIncome,
    manualOtherIncome,
    totalIncome,
    totalExpense,
    currentBalance,
    paidThisMonthCount,
    unpaidThisMonthCount,
  } = useMemo(() => {
    let paidMonths = 0;
    let paidCurrentMonth = 0;
    for (const row of filteredContributions || []) {
      if (!row || !row.monthlyStatus) continue;
      if (row.monthlyStatus[currentMonthKey]) {
        paidCurrentMonth += 1;
      }
      for (const val of Object.values(row.monthlyStatus)) {
        if (val) paidMonths += 1;
      }
    }
    const contribInc = Math.round(paidMonths * monthlyFee * 100) / 100;
    let otherInc = 0;
    let expense = 0;
    for (const t of transactions || []) {
      if (!t) continue;
      if (t.type === 'einnahme' && t.id !== 'tx-4') {
        otherInc += Number(t.amount) || 0;
      } else if (t.type === 'ausgabe') {
        expense += Number(t.amount) || 0;
      }
    }
    const totInc = contribInc + otherInc;
    const balance = Math.round((totInc - expense) * 100) / 100;
    const unpaidCurrentMonth = Math.max(0, (filteredContributions || []).length - paidCurrentMonth);
    return {
      totalPaidMonthsCount: paidMonths,
      contributionIncome: contribInc,
      manualOtherIncome: otherInc,
      totalIncome: totInc,
      totalExpense: expense,
      currentBalance: balance,
      paidThisMonthCount: paidCurrentMonth,
      unpaidThisMonthCount: unpaidCurrentMonth,
    };
  }, [filteredContributions, monthlyFee, transactions]);

  const openEditModal = (tx: KassenTransaction) => {
    setEditingTx({ ...tx });
    setEditAmountInput(
      Number(tx.amount).toLocaleString('de-DE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
    setEditFormError(null);
  };

  const handleQuickContribSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPlayerId || !quickMonthKey) return;
    onTogglePayment(quickPlayerId, quickMonthKey);
    setIsQuickContribModalOpen(false);
  };

  const handleTxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txTitle.trim()) {
      setAddFormError('Bitte einen Verwendungszweck eingeben.');
      return;
    }

    const parsedAmount = parseCurrencyInput(txAmount);
    if (parsedAmount <= 0) {
      setAddFormError('Bitte einen gültigen Betrag größer 0,00 € eingeben.');
      return;
    }
    setAddFormError(null);

    onAddTransaction({
      date: txDate,
      title: txTitle.trim(),
      type: txType,
      amount: parsedAmount,
      category: txCategory,
      recordedBy:
        userRole === 'admin'
          ? 'Nihat Gökler (Admin)'
          : primaryKassenwart
          ? `${primaryKassenwart.name} (Kassenwart)`
          : 'Kassenwart',
    });

    setIsAddTxModalOpen(false);
    setTxTitle('');
    setTxAmount('25,00');
  };

  const handleSetExactBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseCurrencyInput(exactBalanceInput);
    const diff = Math.round((target - currentBalance) * 100) / 100;
    if (Math.abs(diff) < 0.005) {
      setIsExactBalanceModalOpen(false);
      return;
    }

    // Try to update existing Anfangsbestand if it stays >= 0
    const anfangTx = transactions.find(
      (t) => t && t.title.toLowerCase().includes('anfangsbestand') && t.type === 'einnahme'
    );
    if (anfangTx && Number(anfangTx.amount) + diff >= 0) {
      const newAmount = Math.round((Number(anfangTx.amount) + diff) * 100) / 100;
      onEditTransaction({
        ...anfangTx,
        amount: newAmount,
      });
    } else {
      onAddTransaction({
        date: new Date().toISOString().split('T')[0],
        title: 'Kassenstands-Korrektur (Manuell)',
        type: diff > 0 ? 'einnahme' : 'ausgabe',
        amount: Math.abs(diff),
        category: 'Korrektur',
        recordedBy:
          userRole === 'admin'
            ? 'Nihat Gökler (Admin)'
            : primaryKassenwart
            ? `${primaryKassenwart.name} (Kassenwart)`
            : 'Kassenwart',
      });
    }
    setIsExactBalanceModalOpen(false);
  };

  const openFeeRateModal = () => {
    setFeeRateInput(formatFeeNumber(monthlyFee));
    setFeeRateError(null);
    setIsFeeRateModalOpen(true);
  };

  const handleSaveFeeRate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCurrencyInput(feeRateInput);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 500) {
      setFeeRateError('Bitte einen gültigen Monatsbeitrag zwischen 1 € und 500 € eingeben.');
      return;
    }
    onUpdateMonthlyFeeAmount?.(Math.round(parsed * 100) / 100);
    setFeeRateError(null);
    setIsFeeRateModalOpen(false);
  };

  const openEditKassenwartModal = (kw: TeamOfficial) => {
    setIsAddKassenwartMode(false);
    setEditingKassenwart(kw);
    setKwName(kw.name || '');
    setKwPhone(kw.phone || '');
    setKwPaypal(kw.paypal || '');
    setKwIban(kw.iban || '');
    setKwEmail(kw.email || '');
  };

  const openAddKassenwartModal = () => {
    setIsAddKassenwartMode(true);
    setEditingKassenwart({
      id: '',
      role: 'Kassenwart',
      name: '',
      phone: '',
      email: '',
      whatsAppNumber: '',
      paypal: '',
      iban: '',
      responsibilities: [
        `Verwaltung der Mannschaftskasse (${feeShort} mtl. pro Kind)`,
        'Kassenbuch & Beitragsübersicht',
      ],
      bio: 'Kassenwart der Mannschaft.',
    });
    setKwName('');
    setKwPhone('');
    setKwPaypal('');
    setKwIban('');
    setKwEmail('');
  };

  const handleSaveKassenwartModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKassenwart || !kwName.trim()) return;
    const cleanPhone = kwPhone.trim();
    const digits = cleanPhone.replace(/[^\d+]/g, '');
    const waNum = digits.startsWith('+')
      ? digits.slice(1)
      : digits.startsWith('00')
      ? digits.slice(2)
      : digits.startsWith('0')
      ? `49${digits.slice(1)}`
      : digits;

    if (isAddKassenwartMode && onAddOfficial) {
      onAddOfficial({
        role: 'Kassenwart',
        name: kwName.trim(),
        phone: cleanPhone,
        whatsAppNumber: waNum,
        email: kwEmail.trim(),
        paypal: kwPaypal.trim() || undefined,
        iban: kwIban.trim() || undefined,
        responsibilities: editingKassenwart.responsibilities,
        bio: editingKassenwart.bio,
        isPrimaryContact: false,
      });
    } else if (!isAddKassenwartMode && onUpdateOfficial) {
      onUpdateOfficial({
        ...editingKassenwart,
        name: kwName.trim(),
        phone: cleanPhone,
        whatsAppNumber: waNum,
        email: kwEmail.trim(),
        paypal: kwPaypal.trim() || undefined,
        iban: kwIban.trim() || undefined,
      });
    }
    setEditingKassenwart(null);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !editingTx.title.trim()) {
      setEditFormError('Bitte einen Titel eingeben.');
      return;
    }

    const parsedAmount = parseCurrencyInput(editAmountInput);
    if (parsedAmount <= 0) {
      setEditFormError('Bitte einen gültigen Betrag größer 0,00 € eingeben.');
      return;
    }
    setEditFormError(null);

    onEditTransaction({
      ...editingTx,
      title: editingTx.title.trim(),
      amount: parsedAmount,
    });
    setEditingTx(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingTx) return;
    onDeleteTransaction(deletingTx.id);
    setDeletingTx(null);
  };

  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch =
      tx.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.recordedBy.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'alle' || tx.type === filterType;
    return matchesSearch && matchesType;
  });

  // Build detailed chronological Kassenbericht ledger (Transactions + Paid Contributions)
  const reportEntries = useMemo<ReportLedgerEntry[]>(() => {
    const items: Omit<ReportLedgerEntry, 'runningBalance'>[] = [];

    // 1. All Transactions
    (transactions || []).forEach((tx, idx) => {
      if (!tx || tx.id === 'tx-4') return;
      const isCorrection =
        tx.category === 'Korrektur' ||
        tx.title.toLowerCase().includes('korrektur') ||
        tx.title.toLowerCase().includes('anpassung');
      items.push({
        id: tx.id,
        date: tx.date || '2026-09-01',
        sortOrder: idx,
        kind: isCorrection ? 'korrektur' : tx.type,
        title: tx.title,
        subtitle: tx.type === 'einnahme' ? 'Manuelle Einnahme / Bestand' : 'Manuelle Ausgabe',
        category: tx.category,
        recordedBy: tx.recordedBy,
        incomeAmount: tx.type === 'einnahme' ? Number(tx.amount) || 0 : 0,
        expenseAmount: tx.type === 'ausgabe' ? Number(tx.amount) || 0 : 0,
        rawTx: tx,
      });
    });

    // 2. All Paid Contributions from Matrix (grouped cleanly per player or month)
    const monthLabelMap = new Map(KASSEN_MONTHS.map((m) => [m.key, m.label]));
    (filteredContributions || []).forEach((rec, pIdx) => {
      if (!rec || !rec.monthlyStatus) return;
      const paidMonthKeys = KASSEN_MONTHS.map((m) => m.key).filter((k) => !!rec.monthlyStatus[k]);
      if (paidMonthKeys.length === 0) return;

      const latestPaidKey = paidMonthKeys[paidMonthKeys.length - 1];
      const monthNames = paidMonthKeys.map((k) => monthLabelMap.get(k) || k).join(', ');
      const amount = Math.round(paidMonthKeys.length * monthlyFee * 100) / 100;

      items.push({
        id: `contrib-${rec.playerId}`,
        date: `${latestPaidKey}-01`,
        sortOrder: 1000 + pIdx,
        kind: 'beitrag',
        title: `Spielerbeitrag #${rec.playerNumber} ${rec.playerName} (${paidMonthKeys.length}× ${feeLabel})`,
        subtitle: `Bezahlte Monate: ${monthNames}`,
        category: 'Monatsbeitrag',
        recordedBy: 'Beitragsmatrix',
        incomeAmount: amount,
        expenseAmount: 0,
      });
    });

    // Sort chronologically ascending to compute exact running balance
    items.sort((a, b) => {
      const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return a.sortOrder - b.sortOrder;
    });

    let running = 0;
    const withBalance: ReportLedgerEntry[] = items.map((entry) => {
      running = Math.round((running + entry.incomeAmount - entry.expenseAmount) * 100) / 100;
      return {
        ...entry,
        runningBalance: running,
      };
    });

    return withBalance;
  }, [transactions, filteredContributions, monthlyFee, feeLabel]);

  const filteredReportEntries = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reportEntries.filter((entry) => {
      const matchesFilter =
        reportFilter === 'alle'
          ? true
          : reportFilter === 'einnahme'
          ? entry.incomeAmount > 0
          : reportFilter === 'ausgabe'
          ? entry.expenseAmount > 0
          : reportFilter === 'beitrag'
          ? entry.kind === 'beitrag'
          : entry.kind === 'korrektur';

      const matchesSearch =
        !q ||
        entry.title.toLowerCase().includes(q) ||
        (entry.subtitle || '').toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.recordedBy.toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [reportEntries, reportFilter, reportSearch]);

  // Expense breakdown by category for Kassenbericht
  const expenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    (transactions || []).forEach((tx) => {
      if (tx && tx.type === 'ausgabe') {
        const cat = tx.category || 'Sonstiges';
        map[cat] = Math.round(((map[cat] || 0) + (Number(tx.amount) || 0)) * 100) / 100;
      }
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [transactions]);

  const handleDownloadCsvReport = () => {
    const headers = ['Datum', 'Art', 'Titel / Spieler', 'Details', 'Kategorie', 'Erfasser', 'Einnahme (EUR)', 'Ausgabe (EUR)', 'Saldo (EUR)'];
    const rows = reportEntries.map((r) => [
      r.date,
      r.kind.toUpperCase(),
      `"${r.title.replace(/"/g, '""')}"`,
      `"${(r.subtitle || '').replace(/"/g, '""')}"`,
      `"${r.category.replace(/"/g, '""')}"`,
      `"${r.recordedBy.replace(/"/g, '""')}"`,
      r.incomeAmount > 0 ? r.incomeAmount.toFixed(2).replace('.', ',') : '',
      r.expenseAmount > 0 ? r.expenseAmount.toFixed(2).replace('.', ',') : '',
      r.runningBalance.toFixed(2).replace('.', ','),
    ]);
    const csvContent =
      '\uFEFF' +
      [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Kassenbericht_TGH04_C1_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyTextReport = () => {
    const lines = [
      'KASSENBERICHT · TG HILGEN 04 C1-JUGEND',
      `Stand: ${new Date().toLocaleDateString('de-DE')}`,
      `Aktueller Kassenstand: ${formatCurrency(currentBalance)}`,
      `Gesamteinnahmen: ${formatCurrency(totalIncome)} (davon ${formatCurrency(contributionIncome)} Beiträge aus ${totalPaidMonthsCount} Monatszahlungen)`,
      `Gesamtausgaben: ${formatCurrency(totalExpense)}`,
      '',
      'DETAIL-LISTE:',
      ...reportEntries.map(
        (r) =>
          `${r.date} | ${r.title}${r.subtitle ? ` (${r.subtitle})` : ''} | ${
            r.incomeAmount > 0 ? `+${formatCurrency(r.incomeAmount)}` : `-${formatCurrency(r.expenseAmount)}`
          } | Saldo: ${formatCurrency(r.runningBalance)}`
      ),
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
  };

  if (userRole === 'guest') {
    return (
      <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-amber-700" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Mannschaftskasse geschützt</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Kassenstand, Beiträge sowie Ein- und Ausgänge sind nur für angemeldete Mitglieder sichtbar.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <SectionBannerContainer
        sectionId="kasse"
        defaultBorderClass="border border-slate-300"
        className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
      >
        <div className="relative z-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <Wallet className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Mannschaftskasse · TG Hilgen 04 C1
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <p className="text-xs sm:text-sm text-slate-500">
                    Beitragsübersicht September 2026 bis September 2027 · <strong className="text-slate-700">{feeLabel}</strong> monatlich pro Kind ({filteredContributions.length} Spieler)
                  </p>
                  {canEdit && onUpdateMonthlyFeeAmount && (
                    <button
                      type="button"
                      onClick={openFeeRateModal}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-black transition-colors"
                      title="Monatliche Beitragshöhe manuell anpassen"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Beitrag anpassen</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canAddEntries ? (
              <div className="flex flex-wrap items-center gap-2">
                {onManualSave && (
                  <button
                    type="button"
                    onClick={onManualSave}
                    className={`flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-black rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                      isManualSavedSuccess
                        ? 'bg-red-700 text-white ring-2 ring-red-300'
                        : 'bg-red-600 hover:bg-red-700 text-white'
                    }`}
                    title="Kassenstand und Beitragsänderungen im Browser speichern"
                  >
                    {isManualSavedSuccess ? (
                      <>
                        <Check className="w-4 h-4 text-white" />
                        <span>Gespeichert! ✓</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4 text-white" />
                        <span>Kasse speichern</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsQuickContribModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 active:scale-95 rounded-xl shadow-2xs transition-all whitespace-nowrap shrink-0"
                  title={`Neuen Monatsbeitrag (${feeLabel}) verbuchen`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>+ Beitrag ({feeLabel})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAddFormError(null);
                    setIsAddTxModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-95 rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Einnahme / Ausgabe</span>
                </button>

              </div>
            ) : userRole === 'trainer' ? (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 font-bold shadow-2xs">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Trainer-Modus: Kasse nur Ansicht (Bearbeiten nur für Kasse oder Admin)</span>
              </div>
            ) : userRole === 'admin2' ? (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 font-bold shadow-2xs">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Admin 2: Kasse nur Ansichtsmodus (Bearbeiten nicht erlaubt)</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>Ansichtsmodus (Bearbeitung nur mit Login 'Kasse' oder 'Admin')</span>
              </div>
            )}
            <SectionBannerEditButton sectionId="kasse" label="Mannschaftskasse · TG Hilgen 04 C1" />
          </div>
        </div>

        {/* Financial KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-200">
          <div className="bg-emerald-50/80 border border-emerald-300 rounded-2xl p-3.5 shadow-2xs">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-emerald-950 block font-black uppercase tracking-wider">
                Aktueller Kassenstand
              </span>
              <span className="text-[10px] bg-emerald-200 text-emerald-900 font-extrabold px-1.5 py-0.2 rounded shrink-0">
                Live-Automatik
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1 font-mono tabular-nums">
              {formatCurrency(currentBalance)}
            </div>
            <span className="text-[10px] text-emerald-800 font-semibold block mt-0.5 leading-tight">
              {formatCurrency(contributionIncome)} Beiträge + {formatCurrency(manualOtherIncome)} sonst. − {formatCurrency(totalExpense)} Ausgaben
            </span>
            {canEdit && (
              <div className="mt-2 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setExactBalanceInput(
                      currentBalance.toLocaleString('de-DE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    );
                    setIsExactBalanceModalOpen(true);
                  }}
                  className="text-[11px] font-black text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1"
                  title="Kassenstand auf einen exakten Betrag setzen (z.B. 1.153,48 €)"
                >
                  <span>⚡ Kassenstand exakt korrigieren (z.B. 1.153,48 €)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType('einnahme');
                    setTxTitle('Korrektur / Einnahme');
                    setTxCategory('Korrektur');
                    setTxAmount('10,00');
                    setAddFormError(null);
                    setIsAddTxModalOpen(true);
                  }}
                  className="text-[10px] font-semibold text-slate-600 hover:text-slate-900 underline flex items-center gap-1"
                  title="Manuelle Einnahme oder Ausgabe erfassen"
                >
                  <span>✏️ Manuelle Korrektur / Buchung</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-500 block font-semibold">Aus Spielerbeiträgen</span>
              {canEdit && onUpdateMonthlyFeeAmount && (
                <button
                  type="button"
                  onClick={openFeeRateModal}
                  className="text-[10px] font-black text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-0.5 shrink-0"
                  title="Monatsbeitrag-Höhe manuell ändern"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                  <span>{feeLabel}</span>
                </button>
              )}
            </div>
            <div className="text-2xl font-black text-slate-900 mt-0.5 font-mono tabular-nums">
              {formatCurrency(contributionIncome)}
            </div>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              {totalPaidMonthsCount} Monatsbeiträge à {feeLabel} verbucht
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <span className="text-[11px] text-slate-500 block font-semibold">Status Oktober 2026</span>
            <div className="text-sm font-bold text-slate-900 mt-1.5 flex items-center gap-2 font-mono">
              <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                {paidThisMonthCount} Bezahlt
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                {unpaidThisMonthCount} Offen
              </span>
            </div>
            <span className="text-[10px] text-slate-500 block mt-1">
              Soll: {formatCurrency(filteredContributions.length * monthlyFee)} · Ist: {formatCurrency(paidThisMonthCount * monthlyFee)}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <span className="text-[11px] text-slate-500 block font-semibold">Ausgaben & Saldo</span>
            <div className="text-2xl font-black text-rose-600 mt-0.5 font-mono tabular-nums">
              −{formatCurrency(totalExpense)}
            </div>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              Gesamteinnahmen: {formatCurrency(totalIncome)}
            </span>
          </div>
        </div>

        {/* Bank- & Zahlungsdaten Box (Dynamisch aus Verantwortliche / Kassenwart) */}
        <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-emerald-50/70 to-teal-50 border border-emerald-200 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/70">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                💳
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  Zahlungsverbindung für Eltern &amp; Mannschaft{' '}
                  {kassenwarte.length > 0
                    ? `(Kassenwart: ${kassenwarte.map((k) => k.name).join(' & ')})`
                    : '(Kein Kassenwart eingetragen)'}
                </h4>
                <p className="text-[11px] text-slate-600">
                  Bitte bei jeder Überweisung oder PayPal-Zahlung den <strong>Spielernamen</strong> und <strong>Monat</strong> als Verwendungszweck angeben.
                </p>
              </div>
            </div>

            {canEdit && (onUpdateOfficial || onAddOfficial) && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {primaryKassenwart && onUpdateOfficial && (
                  <button
                    type="button"
                    onClick={() => openEditKassenwartModal(primaryKassenwart)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-950 font-bold text-xs flex items-center gap-1 transition-colors shadow-2xs"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Kassenwart / IBAN / PayPal bearbeiten</span>
                  </button>
                )}
                {onAddOfficial && (
                  <button
                    type="button"
                    onClick={openAddKassenwartModal}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 transition-colors shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Kassenwart hinzufügen</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {kassenwarte.length === 0 ? (
            <div className="text-xs text-slate-600 italic py-1">
              Aktuell ist kein Kassenwart eingetragen.
            </div>
          ) : (
            <div className="space-y-3">
              {kassenwarte.map((kw) => {
                const cleanIban = kw.iban?.replace(/\s+/g, '') || '';
                const paypalKey = `paypal-${kw.id}`;
                const ibanKey = `iban-${kw.id}`;

                return (
                  <div key={kw.id} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-slate-900">
                          {kw.role}: {kw.name}
                        </span>
                        {kw.phone && (
                          <a
                            href={`tel:${kw.phone.replace(/\s+/g, '')}`}
                            className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-bold text-[11px] hover:bg-emerald-100 inline-flex items-center gap-1 transition-colors"
                          >
                            <span>📞 {kw.phone}</span>
                          </a>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1.5">
                          {onUpdateOfficial && (
                            <button
                              type="button"
                              onClick={() => openEditKassenwartModal(kw)}
                              className="px-2 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-bold flex items-center gap-1"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Ändern</span>
                            </button>
                          )}
                          {onDeleteOfficial && (
                            <button
                              type="button"
                              onClick={() => onDeleteOfficial(kw.id)}
                              className="p-1 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-rose-600"
                              title={`${kw.name} entfernen`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {(kw.paypal || kw.iban) ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {kw.paypal && (
                          <div className="bg-white p-3 rounded-xl border border-emerald-200 flex items-center justify-between gap-3 shadow-2xs">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                                🅿️ PayPal für Mannschaftskasse:
                              </span>
                              <span className="font-mono font-bold text-slate-900 select-all truncate block text-xs sm:text-sm">
                                {kw.paypal}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(kw.paypal || '');
                                  setCopiedField(paypalKey);
                                  setTimeout(() => setCopiedField(null), 2000);
                                }}
                                className="px-2.5 py-1 text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg border border-blue-200 transition-colors"
                              >
                                {copiedField === paypalKey ? 'Kopiert ✓' : 'Kopieren'}
                              </button>
                              <a
                                href="https://www.paypal.com"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
                              >
                                Zu PayPal
                              </a>
                            </div>
                          </div>
                        )}

                        {kw.iban && (
                          <div className="bg-white p-3 rounded-xl border border-emerald-200 flex items-center justify-between gap-3 shadow-2xs">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                                🏦 Bankverbindung (IBAN):
                              </span>
                              <span className="font-mono font-bold text-slate-900 select-all truncate block text-xs sm:text-sm">
                                {kw.iban}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(cleanIban);
                                setCopiedField(ibanKey);
                                setTimeout(() => setCopiedField(null), 2000);
                              }}
                              className="shrink-0 px-2.5 py-1 text-xs font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-lg border border-emerald-300 transition-colors"
                            >
                              {copiedField === ibanKey ? 'IBAN kopiert ✓' : 'IBAN kopieren'}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[11px] text-emerald-900/75 italic bg-white/70 border border-emerald-200/70 rounded-xl px-3 py-2">
                        Keine IBAN oder PayPal-Adresse hinterlegt.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>
      </SectionBannerContainer>

      {/* Edge / Excel Register Tabs */}
      <SubPageTabBar<KasseSubTabKey>
        defaultOrder={['beitraege', 'kassenbuch', 'kassenbericht']}
        savedOrder={listOrders?.kasseTabOrder}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        canReorder={canReorderTabs}
        onUpdateOrder={(nextOrder) => onUpdateListOrders?.({ kasseTabOrder: nextOrder })}
        colorScope="kasse"
        savedColors={listOrders?.tabColors}
        onUpdateTabColors={(nextColors) => onUpdateListOrders?.({ tabColors: nextColors })}
        items={[
          {
            id: 'beitraege',
            label: `Beitragsmatrix (${filteredContributions.length} · ${feeLabel}/Monat)`,
            icon: <Wallet className="w-3.5 h-3.5" />,
            tone: 'emerald',
          },
          {
            id: 'kassenbuch',
            label: `Kassenbuch (${transactions.length})`,
            icon: <BookOpen className="w-3.5 h-3.5" />,
            tone: 'slate',
          },
          {
            id: 'kassenbericht',
            label: `Kassenbericht (${reportEntries.length})`,
            icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
            tone: 'red',
          },
        ]}
      />

      {/* TAB 1: Beiträge Matrix */}
      {activeTab === 'beitraege' && (
        <div className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <span>Monatliche Beitragszahlungen (Saison 2026/27)</span>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded-full">
                  Live in Kassenstand
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Klicke auf das Kästchen, um {feeLabel} als bezahlt/offen zu markieren. Der <strong>Aktuelle Kassenstand</strong> aktualisiert sich sofort automatisch!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                <span className="w-3 h-3 rounded-md bg-emerald-500 inline-block" />
                <span>Bezahlt ({feeLabel})</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400 font-bold">
                <span className="w-3 h-3 rounded-md bg-slate-100 border border-slate-300 inline-block" />
                <span>Offen</span>
              </span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3 sticky left-0 bg-slate-50 z-10 w-44">Spieler</th>
                  {KASSEN_MONTHS.map((m) => (
                    <th key={m.key} className="p-2.5 text-center whitespace-nowrap font-mono text-[11px]">
                      {m.label}
                    </th>
                  ))}
                  <th className="p-2.5 text-center whitespace-nowrap">Summe</th>
                  {canEdit && <th className="p-2.5 text-center whitespace-nowrap w-16">Aktion</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContributions.map((row) => {
                  const paidCount = Object.values(row.monthlyStatus).filter(Boolean).length;
                  const totalPaid = Math.round(paidCount * monthlyFee * 100) / 100;
                  const linkedPl = players?.find((p) => p.id === row.playerId);
                  const overdueInfo = !linkedPl?.isOffline
                    ? getThreeMonthOverdueMonths(row.monthlyStatus, KASSEN_MONTHS)
                    : null;

                  return (
                    <tr key={row.playerId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3 sticky left-0 bg-white font-bold text-slate-900 shadow-xs z-10 flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-[10px] font-mono font-bold flex items-center justify-center shrink-0 border border-slate-200">
                          #{row.playerNumber}
                        </span>
                        <span className="truncate">{row.playerName}</span>
                        {overdueInfo?.isOverdue3Months && (
                          <span
                            className="shrink-0 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-black whitespace-nowrap"
                            title={`Seit ${overdueInfo.openMonths.length} fälligen Monaten offen (${overdueInfo.openMonths.map((m) => m.label).join(', ')}) – automatische Erinnerung an Spieler & Familie`}
                          >
                            🔔 {overdueInfo.openMonths.length}M offen
                          </span>
                        )}
                      </td>

                      {KASSEN_MONTHS.map((m) => {
                        const isPaid = !!row.monthlyStatus[m.key];
                        const canClickCell = canEdit;
                        return (
                          <td key={m.key} className="p-1.5 text-center">
                            <button
                              type="button"
                              disabled={!canClickCell}
                              onClick={() => onTogglePayment(row.playerId, m.key)}
                              className={`w-7 h-7 rounded-lg font-bold text-[11px] font-mono transition-all ${
                                isPaid
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200'
                              } ${!canClickCell ? 'cursor-default opacity-90' : 'cursor-pointer hover:scale-105 active:scale-95'}`}
                              title={
                                canEdit
                                  ? `${row.playerName} - ${m.label}: Klick zum Ändern (${feeLabel})`
                                  : `${row.playerName} - ${m.label}: ${isPaid ? 'Bezahlt' : 'Offen'}`
                              }
                            >
                              {isPaid ? '✓' : '·'}
                            </button>
                          </td>
                        );
                      })}

                      <td className="p-2.5 text-center font-mono font-black text-slate-800 whitespace-nowrap">
                        {formatFeeLabel(totalPaid)}
                      </td>

                      {canEdit && (
                        <td className="p-2 text-center">
                          {onDeleteContributionRow && (
                            <button
                              type="button"
                              onClick={() => onDeleteContributionRow(row.playerId)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title={`${row.playerName} aus der Beitragsliste entfernen`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Kassenbuch & Buchungsliste (With EDIT / KORRIGIEREN and DELETE) */}
      {activeTab === 'kassenbuch' && (
        <div className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-black text-slate-900 flex flex-wrap items-center gap-2">
                <span>Kassenbuch · Einnahmen &amp; Ausgaben</span>
                {canEdit && (
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded-full">
                    {isAdminFull ? 'Admin' : 'Kassenwart'}: Korrigieren, Ändern &amp; Löschen aktiv ✓
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500">
                {canEdit
                  ? 'Jede Ein- und Auszahlung kann hier direkt korrigiert, auf Einnahme/Ausgabe umgestellt, im Betrag angepasst oder gelöscht werden.'
                  : 'Übersicht aller Ein- und Ausgaben der Mannschaftskasse.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {canAddEntries && (
                <>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setExactBalanceInput(
                          currentBalance.toLocaleString('de-DE', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        );
                        setIsExactBalanceModalOpen(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-bold text-xs shadow-2xs active:scale-95 transition-all"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Saldo korrigieren</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAddFormError(null);
                      setIsAddTxModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs active:scale-95 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Neue Buchung hinzufügen</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
            <input
              type="text"
              placeholder="Buchung durchsuchen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 max-w-sm"
            />

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-bold">Filter:</span>
              {(['alle', 'einnahme', 'ausgabe'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={`px-3 py-1.5 rounded-xl font-bold uppercase text-[10px] transition-all border ${
                    filterType === t
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Transactions List */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {filteredTransactions.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Keine Kassenbuchungen gefunden.
              </div>
            ) : (
              filteredTransactions.map((tx) => {
                const isIncome = tx.type === 'einnahme';

                return (
                  <div
                    key={tx.id}
                    className="p-4 bg-white hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs group"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-100 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {isIncome ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-slate-900 text-sm">{tx.title}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                              isIncome
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {isIncome ? 'Einnahme' : 'Ausgabe'}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="font-mono font-bold text-slate-700 flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {tx.date}
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                            {tx.category}
                          </span>
                          <span>·</span>
                          <span>Erfasst: {tx.recordedBy}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      <div className="text-right font-mono font-black text-base">
                        <span className={isIncome ? 'text-emerald-700' : 'text-rose-700'}>
                          {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                        </span>
                      </div>

                      {/* Admin & Kassenwart Actions: KORRIGIEREN / ÄNDERN und LÖSCHEN */}
                      {canEdit && (
                        <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs transition-all active:scale-95"
                            title="Ein-/Ausgang korrigieren oder ändern"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-amber-700" />
                            <span>Korrigieren</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-all active:scale-95"
                            title="Buchung löschen"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                            <span>Löschen</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: KASSENBERICHT (DETAIL-LISTE) */}
      {activeTab === 'kassenbericht' && (
        <div className="space-y-5">
          {/* Summary & Export Card */}
          <div className="bg-white border border-slate-300 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  <span>Kassenbericht · Detail-Liste (Saison 2026/27)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vollständige Aufstellung aller Einnahmen, Spielerbeiträge, Korrekturen und Ausgaben mit laufendem Saldo.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTextReport}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs transition-all"
                >
                  {copiedReport ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedReport ? 'Bericht kopiert ✓' : 'Bericht kopieren'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCsvReport}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all active:scale-95"
                >
                  <Download className="w-4 h-4" />
                  <span>Excel / CSV Export</span>
                </button>
              </div>
            </div>

            {/* Detail Summary Boxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-[11px] font-bold text-emerald-800 block">+ Manuelle Einnahmen / Bestand</span>
                <span className="text-xl font-black text-emerald-700 font-mono mt-1 block">
                  +{formatCurrency(manualOtherIncome)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200">
                <span className="text-[11px] font-bold text-teal-800 block">+ Spielerbeiträge ({totalPaidMonthsCount} Mon.)</span>
                <span className="text-xl font-black text-teal-700 font-mono mt-1 block">
                  +{formatCurrency(contributionIncome)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200">
                <span className="text-[11px] font-bold text-rose-800 block">− Gesamtausgaben</span>
                <span className="text-xl font-black text-rose-700 font-mono mt-1 block">
                  −{formatCurrency(totalExpense)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900 text-white">
                <span className="text-[11px] font-bold text-slate-300 block">= Aktueller Endbestand</span>
                <span className="text-xl font-black text-emerald-400 font-mono mt-1 block">
                  {formatCurrency(currentBalance)}
                </span>
              </div>
            </div>

            {/* Category breakdown for Expenses */}
            {expenseByCategory.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="font-bold text-slate-600">Ausgaben nach Kategorie:</span>
                {expenseByCategory.map(([cat, sum]) => (
                  <span
                    key={cat}
                    className="px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 font-bold"
                  >
                    {cat}: <span className="font-mono">−{formatCurrency(sum)}</span>
                  </span>
                ))}
              </div>
            )}

            {/* Filter & Search Bar for Report */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
              <input
                type="text"
                placeholder="Im Kassenbericht suchen (Titel, Spieler, Kategorie)..."
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 max-w-sm"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'alle', label: 'Alle Positionen' },
                    { id: 'einnahme', label: '+ Einnahmen' },
                    { id: 'ausgabe', label: '− Ausgaben' },
                    { id: 'beitrag', label: 'Spielerbeiträge' },
                    { id: 'korrektur', label: 'Korrekturen' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setReportFilter(item.id)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-[11px] transition-all border ${
                      reportFilter === item.id
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Detailed Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3 whitespace-nowrap">Datum</th>
                    <th className="p-3 whitespace-nowrap">Art</th>
                    <th className="p-3">Position / Detail</th>
                    <th className="p-3 whitespace-nowrap">Kategorie &amp; Erfasser</th>
                    <th className="p-3 text-right whitespace-nowrap text-emerald-700">Einnahme (+)</th>
                    <th className="p-3 text-right whitespace-nowrap text-rose-700">Ausgabe (−)</th>
                    <th className="p-3 text-right whitespace-nowrap">Saldo</th>
                    {canEdit && <th className="p-3 text-right whitespace-nowrap">Aktion</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReportEntries.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 8 : 7} className="p-8 text-center text-slate-400">
                        Keine Positionen für diesen Filter gefunden.
                      </td>
                    </tr>
                  ) : (
                    filteredReportEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                          {entry.date}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                              entry.kind === 'ausgabe'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : entry.kind === 'beitrag'
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : entry.kind === 'korrektur'
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {entry.kind === 'ausgabe'
                              ? 'Ausgabe'
                              : entry.kind === 'beitrag'
                              ? 'Beitrag'
                              : entry.kind === 'korrektur'
                              ? 'Korrektur'
                              : 'Einnahme'}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-extrabold text-slate-900">{entry.title}</div>
                          {entry.subtitle && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{entry.subtitle}</div>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]">
                            {entry.category}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">{entry.recordedBy}</div>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                          {entry.incomeAmount > 0 ? `+${formatCurrency(entry.incomeAmount)}` : '—'}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                          {entry.expenseAmount > 0 ? `−${formatCurrency(entry.expenseAmount)}` : '—'}
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                          {formatCurrency(entry.runningBalance)}
                        </td>
                        {canEdit && (
                          <td className="p-3 text-right whitespace-nowrap">
                            {entry.rawTx ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(entry.rawTx!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] transition-colors"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Korrigieren</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveTab('beitraege')}
                                className="text-[11px] font-bold text-emerald-700 hover:underline"
                              >
                                Zur Matrix
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                  <tr>
                    <td colSpan={4} className="p-3 text-right uppercase tracking-wider text-[11px]">
                      Gesamtsummen (Kassenbericht):
                    </td>
                    <td className="p-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                      +{formatCurrency(totalIncome)}
                    </td>
                    <td className="p-3 text-right font-mono text-rose-700 whitespace-nowrap">
                      −{formatCurrency(totalExpense)}
                    </td>
                    <td className="p-3 text-right font-mono text-base text-emerald-800 whitespace-nowrap">
                      {formatCurrency(currentBalance)}
                    </td>
                    {canEdit && <td className="p-3" />}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {isAddTxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                <span>Buchung erfassen (Mannschaftskasse)</span>
              </h2>
              <button
                onClick={() => setIsAddTxModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTxSubmit} className="space-y-4 text-xs">
              {addFormError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  {addFormError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTxType('einnahme')}
                  className={`py-2 rounded-xl font-bold border transition-colors ${
                    txType === 'einnahme'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  + Einnahme
                </button>
                <button
                  type="button"
                  onClick={() => setTxType('ausgabe')}
                  className={`py-2 rounded-xl font-bold border transition-colors ${
                    txType === 'ausgabe'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  - Ausgabe
                </button>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Verwendungszweck / Titel *</label>
                <input
                  type="text"
                  required
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  placeholder="z.B. Neue Trainingsbälle oder Obst & Traubenzucker"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:ring-1 focus:ring-emerald-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Betrag (€) *</label>
                  <input
                    type="text"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="z.B. 25,00 oder 1153,48"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400 font-normal">Komma oder Punkt möglich (z.B. 25,50)</span>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Datum</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Kategorie</label>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value as KassenTransaction['category'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  <option value="Obst & Verpflegung">Obst &amp; Verpflegung</option>
                  <option value="Ausrüstung">Ausrüstung</option>
                  <option value="Turniergebühr">Turniergebühr</option>
                  <option value="Monatsbeitrag">Monatsbeitrag (Manuell)</option>
                  <option value="Korrektur">Korrektur</option>
                  <option value="Sonstiges">Sonstiges</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddTxModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs active:scale-95"
                >
                  Buchung speichern ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Correct Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-amber-600" />
                <span>Kassenbuchung korrigieren / ändern</span>
              </h2>
              <button
                onClick={() => setEditingTx(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 text-xs">
              {editFormError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  {editFormError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTx({ ...editingTx, type: 'einnahme' })}
                  className={`py-2 rounded-xl font-bold border transition-colors ${
                    editingTx.type === 'einnahme'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  + Einnahme
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTx({ ...editingTx, type: 'ausgabe' })}
                  className={`py-2 rounded-xl font-bold border transition-colors ${
                    editingTx.type === 'ausgabe'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  - Ausgabe
                </button>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Verwendungszweck / Titel *</label>
                <input
                  type="text"
                  required
                  value={editingTx.title}
                  onChange={(e) => setEditingTx({ ...editingTx, title: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:ring-1 focus:ring-emerald-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Betrag (€) *</label>
                  <input
                    type="text"
                    required
                    value={editAmountInput}
                    onChange={(e) => setEditAmountInput(e.target.value)}
                    placeholder="z.B. 1272,48"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Komma oder Punkt möglich</span>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Datum</label>
                  <input
                    type="date"
                    required
                    value={editingTx.date}
                    onChange={(e) => setEditingTx({ ...editingTx, date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Kategorie</label>
                  <select
                    value={editingTx.category}
                    onChange={(e) => setEditingTx({ ...editingTx, category: e.target.value as KassenTransaction['category'] })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value="Monatsbeitrag">Monatsbeitrag</option>
                    <option value="Obst & Verpflegung">Obst &amp; Verpflegung</option>
                    <option value="Ausrüstung">Ausrüstung</option>
                    <option value="Turniergebühr">Turniergebühr</option>
                    <option value="Korrektur">Korrektur</option>
                    <option value="Sonstiges">Sonstiges</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Erfasst von</label>
                  <input
                    type="text"
                    value={editingTx.recordedBy}
                    onChange={(e) => setEditingTx({ ...editingTx, recordedBy: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs active:scale-95"
                >
                  Korrektur speichern ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {deletingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-900">
                Buchung löschen?
              </h3>
              <p className="text-slate-500">
                Möchtest du diese Buchung wirklich unwiderruflich aus dem Kassenbuch entfernen?
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900">{deletingTx.title}</div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                <span>{deletingTx.date} · {deletingTx.category}</span>
                <span className={deletingTx.type === 'einnahme' ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                  {deletingTx.type === 'einnahme' ? '+' : '-'} {formatCurrency(deletingTx.amount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingTx(null)}
                className="py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="py-2.5 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-xs active:scale-95 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Ja, löschen</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Beitrag verbuchen Modal */}
      {isQuickContribModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-slate-900">
                  Neuen Monatsbeitrag verbuchen ({feeLabel})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickContribModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickContribSubmit} className="space-y-4">
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                <span className="font-extrabold flex items-center gap-1.5 text-xs">
                  <span>⚡ Direkte Kassenstand-Buchung</span>
                </span>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Nach dem Speichern wird der Monatsbeitrag ({feeLabel}) in der Spieler-Matrix gesetzt und der <strong>Aktuelle Kassenstand</strong> erhöht sich automatisch!
                </p>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Spieler auswählen *</label>
                <select
                  required
                  value={quickPlayerId}
                  onChange={(e) => setQuickPlayerId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold text-xs"
                >
                  {filteredContributions.map((c) => (
                    <option key={c.playerId} value={c.playerId}>
                      #{c.playerNumber} {c.playerName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Beitragsmonat auswählen *</label>
                <select
                  required
                  value={quickMonthKey}
                  onChange={(e) => setQuickMonthKey(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold text-xs"
                >
                  {KASSEN_MONTHS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label} ({m.year})
                    </option>
                  ))}
                </select>
              </div>

              {/* Current status preview */}
              {(() => {
                const rec = contributions.find((c) => c.playerId === quickPlayerId);
                const isPaid = rec ? !!rec.monthlyStatus[quickMonthKey] : false;
                return (
                  <>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <span className="text-slate-600 font-semibold">Aktueller Status:</span>
                      <span
                        className={`font-black px-2.5 py-1 rounded-md text-[11px] ${
                          isPaid
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-100 text-amber-900 border border-amber-200'
                        }`}
                      >
                        {isPaid ? `Bereits als Bezahlt (${feeLabel}) verbucht` : `Noch Offen (${feeLabel})`}
                      </span>
                    </div>

                    <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setIsQuickContribModalOpen(false)}
                        className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {`Beitrag (${feeLabel}) umschalten & anpassen ✓`}
                        </span>
                      </button>
                    </div>
                  </>
                );
              })()}
            </form>
          </div>
        </div>
      )}

      {/* Exact Balance Setting Modal */}
      {isExactBalanceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                <span>Exakten Kassenstand korrigieren</span>
              </h2>
              <button
                onClick={() => setIsExactBalanceModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSetExactBalance} className="space-y-4 text-xs">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1">
                <div className="text-xs font-bold text-emerald-950">
                  Aktueller Kassenstand im System: <span className="font-mono">{formatCurrency(currentBalance)}</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Gib hier deinen tatsächlichen Kassenstand mit zwei Nachkommastellen ein (z.B. <strong className="font-mono">1153,48</strong>).
                  Das System passt den Anfangsbestand bzw. eine Korrekturbuchung automatisch auf den Cent genau an.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">Gewünschter Kassenstand (€) *</label>
                  <button
                    type="button"
                    onClick={() => setExactBalanceInput('1153,48')}
                    className="text-[11px] font-bold text-emerald-700 hover:underline font-mono"
                  >
                    1.153,48 € übernehmen
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={exactBalanceInput}
                  onChange={(e) => setExactBalanceInput(e.target.value)}
                  placeholder="z.B. 1153,48"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-base text-slate-900 font-mono font-black focus:ring-2 focus:ring-emerald-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Komma oder Punkt möglich (Format: 0,00 €)
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsExactBalanceModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kassenstand auf Cent genau anpassen ✓</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Kassenwart & Zahlungsdaten Edit Modal */}
      {editingKassenwart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                <span>
                  {isAddKassenwartMode ? 'Kassenwart hinzufügen' : 'Kassenwart & Zahlungsdaten bearbeiten'}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setEditingKassenwart(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveKassenwartModal} className="space-y-3.5">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Name des Kassenwarts *</label>
                <input
                  type="text"
                  required
                  value={kwName}
                  onChange={(e) => setKwName(e.target.value)}
                  placeholder="z.B. Johanna"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">Telefonnummer</label>
                  {kwPhone && (
                    <button
                      type="button"
                      onClick={() => setKwPhone('')}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Löschen</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={kwPhone}
                  onChange={(e) => setKwPhone(e.target.value)}
                  placeholder="z.B. +49 176 72641432"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">🅿️ PayPal (optional)</label>
                  {kwPaypal && (
                    <button
                      type="button"
                      onClick={() => setKwPaypal('')}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>PayPal löschen</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={kwPaypal}
                  onChange={(e) => setKwPaypal(e.target.value)}
                  placeholder="z.B. name@gmx.de"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">🏦 IBAN (optional)</label>
                  {kwIban && (
                    <button
                      type="button"
                      onClick={() => setKwIban('')}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>IBAN löschen</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={kwIban}
                  onChange={(e) => setKwIban(e.target.value)}
                  placeholder="z.B. DE37 5001 0517 5530 2388 01"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">E-Mail (optional)</label>
                  {kwEmail && (
                    <button
                      type="button"
                      onClick={() => setKwEmail('')}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Löschen</span>
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  value={kwEmail}
                  onChange={(e) => setKwEmail(e.target.value)}
                  placeholder="name@beispiel.de"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingKassenwart(null)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-black text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs active:scale-95"
                >
                  Speichern ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Monthly Contribution Rate Adjustment Modal (Admin Only) */}
      {isFeeRateModalOpen && canEdit && onUpdateMonthlyFeeAmount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFeeRateModalOpen(false);
          }}
        >
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <h2 className="text-base font-black text-slate-900">
                  Monatsbeitrag-Höhe anpassen
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFeeRateModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFeeRate} className="space-y-4">
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-[11px] leading-relaxed">
                Aktuell beträgt der monatliche Kassenbeitrag pro Spieler <strong>{feeLabel}</strong>. Nach der Anpassung werden alle Beitragssummen und der Kassenstand automatisch mit dem neuen Betrag berechnet.
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Neuer Monatsbeitrag in € *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={feeRateInput}
                    onChange={(e) => {
                      setFeeRateInput(e.target.value);
                      setFeeRateError(null);
                    }}
                    placeholder="z.B. 10 oder 12,50"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 pr-9 py-2.5 text-slate-900 font-mono font-black text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 font-black">
                    €
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500 mr-1">Schnellwahl:</span>
                {[10, 12, 15, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setFeeRateInput(formatFeeNumber(preset));
                      setFeeRateError(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-black text-[11px] transition-colors ${
                      Math.abs(parseCurrencyInput(feeRateInput) - preset) < 0.01
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    {preset} €
                  </button>
                ))}
              </div>

              {feeRateError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  {feeRateError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFeeRateModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-black text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Übernehmen &amp; berechnen ✓</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
