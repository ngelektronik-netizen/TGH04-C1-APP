export function getShareableAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  let origin = window.location.origin || '';
  if (origin.includes('://ais-dev-')) {
    origin = origin.replace('://ais-dev-', '://ais-pre-');
  }
  return origin.replace(/\/+$/, '');
}

export function getShareableInviteUrl(): string {
  const origin = getShareableAppOrigin();
  if (!origin) return '';
  return `${origin}/?invite=guest`;
}

export function extractPhoneFromText(raw?: string | null): string {
  if (!raw) return '';
  const match = raw.match(/(?:\+?\d[\d\s\-/()]{6,}\d)/);
  return match ? match[0].trim() : '';
}

export function normalizePhoneForWhatsApp(raw?: string | null): string {
  if (!raw) return '';
  let digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    digits = `49${digits.slice(1)}`;
  }
  const cleanDigits = digits.replace(/\D/g, '');
  return cleanDigits.length >= 7 ? cleanDigits : '';
}

export async function copyTextReliably(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below handles iframe / restricted clipboard permissions
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
