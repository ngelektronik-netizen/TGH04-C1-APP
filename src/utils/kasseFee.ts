import { ClubProfile } from '../types/football';

export const DEFAULT_MONTHLY_CONTRIBUTION = 10;

export function normalizeContributionAmount(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 500) {
    return DEFAULT_MONTHLY_CONTRIBUTION;
  }
  return Math.round(num * 100) / 100;
}

export function extractContributionAmountFromText(text?: string | null): number | null {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(/(\d+(?:[.,]\d{1,2})?)\s*€/);
  if (!match) return null;
  const parsed = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 500) return null;
  return Math.round(parsed * 100) / 100;
}

export function resolveMonthlyContributionAmount(profile?: Partial<ClubProfile> | null): number {
  if (!profile) return DEFAULT_MONTHLY_CONTRIBUTION;
  if (
    typeof profile.monthlyContributionAmount === 'number' &&
    Number.isFinite(profile.monthlyContributionAmount) &&
    profile.monthlyContributionAmount > 0 &&
    profile.monthlyContributionAmount <= 500
  ) {
    return Math.round(profile.monthlyContributionAmount * 100) / 100;
  }
  const fromText = extractContributionAmountFromText(profile.monthlyFee);
  return fromText ?? DEFAULT_MONTHLY_CONTRIBUTION;
}

export function formatFeeNumber(amount: number): string {
  const clean = Math.round(amount * 100) / 100;
  if (Math.abs(clean - Math.round(clean)) < 0.001) {
    return String(Math.round(clean));
  }
  return clean.toLocaleString('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatFeeLabel(amount: number): string {
  return `${formatFeeNumber(amount)} €`;
}

export function formatFeeShort(amount: number): string {
  return `${formatFeeNumber(amount)}€`;
}

export function buildMonthlyFeeDescription(amount: number, existingText?: string): string {
  const short = formatFeeShort(amount);
  const base = (existingText || '').trim();
  if (!base) {
    return `${short} pro Kind (September bis September)`;
  }
  if (/(\d+(?:[.,]\d{1,2})?)\s*€/.test(base)) {
    return base.replace(/(\d+(?:[.,]\d{1,2})?)\s*€/, short);
  }
  return `${short} pro Kind · ${base}`;
}

export function getBerlinCurrentMonthKey(nowMs = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date(nowMs));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    if (y && m) return `${y}-${m}`;
  } catch {
    // Fallback below
  }
  return new Date(nowMs).toISOString().slice(0, 7);
}

export function getThreeMonthOverdueMonths(
  monthlyStatus: Record<string, boolean> | undefined,
  seasonMonths: { key: string; label: string }[],
  nowMs = Date.now()
): {
  isOverdue3Months: boolean;
  openMonths: { key: string; label: string }[];
  lastThreeDueMonths: { key: string; label: string }[];
  currentMonthKey: string;
} {
  const currentMonthKey = getBerlinCurrentMonthKey(nowMs);
  const dueMonths = seasonMonths.filter((m) => m.key <= currentMonthKey);
  if (dueMonths.length < 3) {
    return {
      isOverdue3Months: false,
      openMonths: [],
      lastThreeDueMonths: [],
      currentMonthKey,
    };
  }
  const lastThreeDueMonths = dueMonths.slice(-3);
  const statusMap = monthlyStatus || {};
  const isOverdue3Months = lastThreeDueMonths.every((m) => !statusMap[m.key]);
  const openMonths = dueMonths.filter((m) => !statusMap[m.key]);
  return {
    isOverdue3Months,
    openMonths,
    lastThreeDueMonths,
    currentMonthKey,
  };
}

