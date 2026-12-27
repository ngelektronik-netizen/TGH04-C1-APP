import { MemberAccount } from '../types/football';

export type ManagedCredentialRole = 'admin' | 'kasse' | 'trainer';

export interface RolePasswords {
  admin: string;
  kasse: string;
  trainer: string;
}

export interface RolePasswordHashes {
  admin: string;
  kasse: string;
  trainer: string;
}

export const DEFAULT_ROLE_PASSWORDS: RolePasswords = {
  admin: 'Furkan-12',
  kasse: 'Geld',
  trainer: 'tgh04c1',
};

const PASSWORD_SALT = 'TGH04-C1-2026-AUTH';

async function sha256Hex(raw: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(raw);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if WebCrypto unavailable
  }
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `fb-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export async function hashRolePassword(
  role: ManagedCredentialRole,
  password: string
): Promise<string> {
  return sha256Hex(`${PASSWORD_SALT}:${role}:${password}`);
}

export async function hashMemberPassword(
  username: string,
  password: string
): Promise<string> {
  const cleanUser = username.trim().toLowerCase();
  return sha256Hex(`${PASSWORD_SALT}:member:${cleanUser}:${password}`);
}

export async function verifyMemberCredentials(
  usernameInput: string,
  passwordInput: string,
  memberAccounts: MemberAccount[]
): Promise<{
  ok: boolean;
  status?: 'pending' | 'blocked' | 'not_found' | 'wrong_password';
  account?: MemberAccount;
}> {
  const cleanUser = usernameInput.trim().toLowerCase();
  const cleanPass = passwordInput.trim();
  if (!cleanUser || !cleanPass) return { ok: false, status: 'not_found' };

  const match = memberAccounts.find(
    (acc) => acc.username.trim().toLowerCase() === cleanUser
  );
  if (!match) return { ok: false, status: 'not_found' };

  if (match.status === 'blocked') {
    return { ok: false, status: 'blocked', account: match };
  }

  const candidateHash = await hashMemberPassword(match.username, cleanPass);
  if (candidateHash !== match.passwordHash) {
    return { ok: false, status: 'wrong_password', account: match };
  }

  if (match.status !== 'approved') {
    return { ok: false, status: 'pending', account: match };
  }

  return { ok: true, account: match };
}

export async function computeRolePasswordHashes(
  passwords: RolePasswords
): Promise<RolePasswordHashes> {
  const [admin, kasse, trainer] = await Promise.all([
    hashRolePassword('admin', passwords.admin),
    hashRolePassword('kasse', passwords.kasse),
    hashRolePassword('trainer', passwords.trainer),
  ]);
  return { admin, kasse, trainer };
}

export async function verifyRoleCredentials(
  usernameInput: string,
  passwordInput: string,
  localPasswords: RolePasswords,
  cloudHashes?: Partial<RolePasswordHashes> | null
): Promise<{
  ok: boolean;
  displayUsername?: string;
  role?: 'admin' | 'kasse' | 'trainer';
}> {
  const cleanUser = usernameInput.trim().toLowerCase();
  const cleanPass = passwordInput.trim();
  if (!cleanUser || !cleanPass) return { ok: false };

  let targetRole: ManagedCredentialRole | null = null;
  let displayUsername = '';

  if (
    cleanUser === 'admin' ||
    cleanUser === 'admin (nihat)' ||
    cleanUser === 'n.gökler' ||
    cleanUser === 'n.goekler' ||
    cleanUser === 'nihat' ||
    cleanUser === 'ngelektronik@gmail.com'
  ) {
    targetRole = 'admin';
    displayUsername = 'Admin (Nihat)';
  } else if (cleanUser === 'kasse' || cleanUser === 'kassenwart') {
    targetRole = 'kasse';
    displayUsername = 'Kasse';
  } else if (cleanUser === 'trainer') {
    targetRole = 'trainer';
    displayUsername = 'Trainer';
  }

  if (!targetRole) return { ok: false };

  const expectedHash = cloudHashes?.[targetRole];
  const localExpectedPass = localPasswords?.[targetRole] || DEFAULT_ROLE_PASSWORDS[targetRole];

  if (expectedHash) {
    const candidateHash = await hashRolePassword(targetRole, cleanPass);
    if (candidateHash === expectedHash) {
      return { ok: true, displayUsername, role: targetRole };
    }
    if (targetRole === 'kasse') {
      const defaultHash = await hashRolePassword('kasse', DEFAULT_ROLE_PASSWORDS.kasse);
      if (expectedHash === defaultHash && cleanPass.toLowerCase() === 'geld') {
        return { ok: true, displayUsername, role: targetRole };
      }
    }
    if (targetRole === 'trainer') {
      const defaultHash = await hashRolePassword('trainer', DEFAULT_ROLE_PASSWORDS.trainer);
      if (expectedHash === defaultHash && cleanPass.toLowerCase() === 'tgh04c1') {
        return { ok: true, displayUsername, role: targetRole };
      }
    }
    return { ok: false };
  }

  if (cleanPass === localExpectedPass) {
    return { ok: true, displayUsername, role: targetRole };
  }
  if (
    targetRole === 'kasse' &&
    localExpectedPass === DEFAULT_ROLE_PASSWORDS.kasse &&
    cleanPass.toLowerCase() === 'geld'
  ) {
    return { ok: true, displayUsername, role: targetRole };
  }
  if (
    targetRole === 'trainer' &&
    localExpectedPass === DEFAULT_ROLE_PASSWORDS.trainer &&
    cleanPass.toLowerCase() === 'tgh04c1'
  ) {
    return { ok: true, displayUsername, role: targetRole };
  }

  return { ok: false };
}
