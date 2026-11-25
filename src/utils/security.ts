import { OwnerConfig, TeamMemberAccount, UserRoleOverride } from '../types';

export const DEFAULT_OWNER_ID = 'owner';
export const CREDENTIAL_SALT = 'studyverse-owner-sec-v2';

// Salted SHA-256 hex digest for username "owner" + 4-digit Owner Password "8055" (never ships plaintext)
export const DEFAULT_OWNER_PASSWORD_HASH =
  '316769e08b458885f45f95cabfb7d0099b51211d39bf5515dcaa477c4bf84280';
const LEGACY_DEFAULT_OWNER_PASSWORD_HASH =
  '31dec9bebe328a6d72977033bd8d00a85d85c8d53e29018357b0a073f7d4a1ba';

/**
 * Pure-JS synchronous SHA-256 fallback so hashing works even on non-HTTPS WebViews/LAN previews
 */
function sha256FallbackHex(ascii: string): string {
  const utf8 = unescape(encodeURIComponent(ascii));
  const words: number[] = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8);
  }
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const W = new Array<number>(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 16; t++) {
      W[t] = words[i + t] | 0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, W[t - 15]) ^ rotr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
      const s1 = rotr(17, W[t - 2]) ^ rotr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }

  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export async function hashCredential(username: string, secret: string): Promise<string> {
  const input = `${CREDENTIAL_SALT}:${username.trim().toLowerCase()}:${secret.trim()}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const enc = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fallback below
    }
  }
  return sha256FallbackHex(input);
}

/**
 * Constant-time string comparison to reduce timing side channels
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Validates that password is at least 4 characters/digits and not a trivial pattern
 */
export function validateStrongPassword(password: string): { valid: boolean; reason?: string } {
  const clean = password.trim();
  if (clean.length < 4) {
    return { valid: false, reason: 'Password must be at least 4 digits or characters.' };
  }
  if (clean.length > 64) {
    return { valid: false, reason: 'Password cannot exceed 64 characters.' };
  }
  const weakPatterns = [
    '0000',
    '1111',
    '2222',
    '3333',
    '4444',
    '5555',
    '6666',
    '7777',
    '8888',
    '9999',
    '1234',
    '4321',
    '00000000',
    '11111111',
    '22222222',
    '33333333',
    '44444444',
    '55555555',
    '66666666',
    '77777777',
    '88888888',
    '99999999',
    '12345678',
    '87654321',
    'password',
    '123456789',
  ];
  if (weakPatterns.includes(clean.toLowerCase())) {
    return {
      valid: false,
      reason: 'Choose a stronger 4+ digit password (avoid sequential or repeated digits like 1234 or 0000).',
    };
  }
  return { valid: true };
}

/**
 * Verifies Owner credentials strictly against ownerId ("owner") & SHA-256 password hash.
 */
export async function verifyOwnerCredentialsLocal(
  username: string,
  password: string,
  ownerConfig: OwnerConfig
): Promise<boolean> {
  const rawUser = username.trim().toLowerCase();
  const rawPass = password.trim();
  if (!rawUser || !rawPass) return false;

  const expectedOwnerId = (ownerConfig.ownerId || DEFAULT_OWNER_ID).trim().toLowerCase();
  if (!constantTimeEqual(rawUser, expectedOwnerId)) {
    return false;
  }

  const candidateHash = await hashCredential(expectedOwnerId, rawPass);
  const rawStoredHash = ownerConfig.ownerPasswordHash || DEFAULT_OWNER_PASSWORD_HASH;
  const storedHash =
    rawStoredHash.toLowerCase() === LEGACY_DEFAULT_OWNER_PASSWORD_HASH
      ? DEFAULT_OWNER_PASSWORD_HASH
      : rawStoredHash.toLowerCase();
  if (constantTimeEqual(candidateHash, storedHash)) {
    return true;
  }

  // Only if owner intentionally saved a custom password locally in same session (non-legacy)
  if (ownerConfig.ownerPassword && ownerConfig.ownerPassword !== '7777') {
    return constantTimeEqual(rawPass, ownerConfig.ownerPassword.trim());
  }
  return false;
}

/**
 * Verifies a Team Member account using salted SHA-256 hash or password.
 */
export async function verifyTeamCredentialsLocal(
  userId: string,
  password: string,
  teamMembers: TeamMemberAccount[]
): Promise<TeamMemberAccount | null> {
  const rawUser = userId.trim().toLowerCase();
  const rawPass = password.trim();
  if (!rawUser || !rawPass) return null;

  const candidateHash = await hashCredential(rawUser, rawPass);
  for (const member of teamMembers) {
    if (member.userId.trim().toLowerCase() !== rawUser) continue;
    if (member.passwordHash && constantTimeEqual(candidateHash, member.passwordHash)) {
      return member;
    }
    if (member.password && constantTimeEqual(rawPass, member.password)) {
      return member;
    }
  }
  return null;
}

export function sanitizeUserRolesMap(
  raw: unknown
): Record<string, UserRoleOverride> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const clean: Record<string, UserRoleOverride> = {};
  let count = 0;
  for (const [uid, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 2500) break;
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(uid)) continue;
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const role = obj.role === 'admin' || obj.role === 'vip' || obj.role === 'user' ? obj.role : 'user';
    const status =
      obj.status === 'disabled' || obj.status === 'banned' || obj.status === 'removed'
        ? obj.status
        : 'active';
    const updatedAt = typeof obj.updatedAt === 'number' && obj.updatedAt > 0 ? obj.updatedAt : Date.now();
    const rawBanUntil =
      typeof obj.banUntil === 'number' && Number.isFinite(obj.banUntil) && obj.banUntil > 0
        ? Math.floor(obj.banUntil)
        : null;
    const rawBanReason =
      typeof obj.banReason === 'string'
        ? obj.banReason.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 160)
        : '';
    clean[uid] = {
      role,
      status,
      ...(rawBanUntil !== null ? { banUntil: rawBanUntil } : { banUntil: null }),
      ...(rawBanReason ? { banReason: rawBanReason } : {}),
      updatedAt,
    };
    count++;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Strips plaintext passwords/PINs before saving to Firestore or exposing in client state.
 */
export function sanitizeOwnerConfigForPublicSync(config: OwnerConfig): OwnerConfig {
  const cleanTeam = Array.isArray(config.teamMembers)
    ? config.teamMembers.map((m) => {
        const copy: TeamMemberAccount = {
          id: String(m.id || ''),
          userId: String(m.userId || '').slice(0, 64),
          name: String(m.name || m.userId || 'Admin').slice(0, 60),
          active: m.active !== false,
          createdAt: typeof m.createdAt === 'number' && m.createdAt > 0 ? m.createdAt : Date.now(),
        };
        if (m.passwordHash) copy.passwordHash = m.passwordHash;
        return copy;
      })
    : [];

  const cleanName = String(config.name || '').trim().slice(0, 80) || 'Owner_Official';
  const cleanTitle = String(config.title || '').trim().slice(0, 160);
  const rawOwnerId = String(config.ownerId || DEFAULT_OWNER_ID).trim().toLowerCase().slice(0, 40);
  const cleanOwnerId = rawOwnerId.length >= 2 ? rawOwnerId : DEFAULT_OWNER_ID;
  const candidateHash =
    typeof config.ownerPasswordHash === 'string' && /^[a-f0-9]{64}$/i.test(config.ownerPasswordHash)
      ? config.ownerPasswordHash.toLowerCase()
      : DEFAULT_OWNER_PASSWORD_HASH;
  const cleanHash =
    candidateHash === LEGACY_DEFAULT_OWNER_PASSWORD_HASH ? DEFAULT_OWNER_PASSWORD_HASH : candidateHash;
  const cleanUserRoles = sanitizeUserRolesMap(config.userRoles);

  return {
    name: cleanName,
    avatarUrl: typeof config.avatarUrl === 'string' ? config.avatarUrl : '',
    title: cleanTitle,
    bio: typeof config.bio === 'string' ? config.bio : '',
    quote: typeof config.quote === 'string' ? config.quote : '',
    quoteAuthor: typeof config.quoteAuthor === 'string' ? config.quoteAuthor : '',
    ownerId: cleanOwnerId,
    ownerPasswordHash: cleanHash,
    teamMembers: cleanTeam,
    ...(cleanUserRoles ? { userRoles: cleanUserRoles } : {}),
    ...(typeof config.defaultChatWallpaperUrl === 'string' &&
    config.defaultChatWallpaperUrl.length <= 340_000
      ? { defaultChatWallpaperUrl: config.defaultChatWallpaperUrl }
      : {}),
  };
}

/**
 * Upgrades legacy ownerConfig (e.g., removing legacy "7777" adminPin) into hardened config.
 */
export function normalizeSecureOwnerConfig(raw?: Partial<OwnerConfig> | null): OwnerConfig {
  const base = raw || {};
  const ownerId = (base.ownerId || DEFAULT_OWNER_ID).trim().toLowerCase();
  const rawHash =
    typeof base.ownerPasswordHash === 'string' && /^[a-f0-9]{64}$/i.test(base.ownerPasswordHash)
      ? base.ownerPasswordHash.toLowerCase()
      : DEFAULT_OWNER_PASSWORD_HASH;
  const resolvedHash =
    rawHash === LEGACY_DEFAULT_OWNER_PASSWORD_HASH ? DEFAULT_OWNER_PASSWORD_HASH : rawHash;

  const cleanTeam = Array.isArray(base.teamMembers)
    ? base.teamMembers.map((m) => ({
        id: m.id,
        userId: m.userId,
        name: m.name,
        active: m.active,
        createdAt: m.createdAt,
        ...(m.passwordHash ? { passwordHash: m.passwordHash } : {}),
        ...(m.password ? { password: m.password } : {}),
      }))
    : [];
  const cleanUserRoles = sanitizeUserRolesMap(base.userRoles);

  return {
    name: base.name || 'Owner_Official',
    avatarUrl: base.avatarUrl || '',
    title: base.title || 'Platform Administrator & Creator',
    bio: base.bio || '',
    quote: base.quote || '',
    quoteAuthor: base.quoteAuthor || '',
    ownerId,
    ownerPasswordHash: resolvedHash,
    teamMembers: cleanTeam,
    ...(cleanUserRoles ? { userRoles: cleanUserRoles } : {}),
    ...(typeof base.defaultChatWallpaperUrl === 'string' &&
    base.defaultChatWallpaperUrl.length <= 340_000
      ? { defaultChatWallpaperUrl: base.defaultChatWallpaperUrl }
      : {}),
  };
}

/**
 * Brute-force rate limiter / lockout state stored per login scope
 */
interface LockoutRecord {
  failures: number;
  lockedUntil: number;
}

const LOCKOUT_PREFIX = 'studyverse_auth_lock_v1_';

export type AuthLockoutScope = 'admin' | 'super_profile' | 'team_chat_access' | 'user_login';

export function getLockoutRemainingMs(scope: AuthLockoutScope): number {
  try {
    const raw = localStorage.getItem(`${LOCKOUT_PREFIX}${scope}`);
    if (!raw) return 0;
    const rec = JSON.parse(raw) as LockoutRecord;
    const rem = (rec.lockedUntil || 0) - Date.now();
    return rem > 0 ? rem : 0;
  } catch {
    return 0;
  }
}

export function recordAuthFailure(scope: AuthLockoutScope): {
  failures: number;
  lockedUntil: number;
} {
  let failures = 1;
  try {
    const raw = localStorage.getItem(`${LOCKOUT_PREFIX}${scope}`);
    if (raw) {
      const prev = JSON.parse(raw) as LockoutRecord;
      failures = (prev.failures || 0) + 1;
    }
  } catch {
    failures = 1;
  }

  let lockMs = 0;
  if (failures >= 8) {
    lockMs = 120_000; // 2 minutes cooldown after 8 failures
  } else if (failures >= 5) {
    lockMs = 30_000; // 30 seconds cooldown after 5 failures
  }

  const lockedUntil = lockMs > 0 ? Date.now() + lockMs : 0;
  try {
    localStorage.setItem(
      `${LOCKOUT_PREFIX}${scope}`,
      JSON.stringify({ failures, lockedUntil })
    );
  } catch {
    // ignore
  }
  return { failures, lockedUntil };
}

export function clearAuthFailures(scope: AuthLockoutScope): void {
  try {
    localStorage.removeItem(`${LOCKOUT_PREFIX}${scope}`);
  } catch {
    // ignore
  }
}

/**
 * Sanitizes URLs to block javascript:, vbscript:, data:text/html XSS vectors
 */
export function sanitizeUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;

  try {
    const parsed = new URL(trimmed, 'https://example.com');
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Sanitizes text input by stripping dangerous control characters and clamping length
 */
export function sanitizeDisplayText(text: string, maxLen: number = 2000): string {
  return (text || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

const RESERVED_USERNAMES = new Set([
  'owner',
  'admin',
  'administrator',
  'superadmin',
  'root',
  'system',
  'support',
  'official',
  'moderator',
  'mod',
  'staff',
  'studyverse',
  'null',
  'undefined',
]);

export function normalizeUsername(raw?: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function validateUsernameFormat(raw?: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const trimmed = (raw || '').trim().toLowerCase().replace(/^@+/, '');
  if (!trimmed) {
    return { valid: false, normalized: '', reason: 'Username is required.' };
  }
  if (!/^[a-z0-9_]{3,24}$/.test(trimmed)) {
    return {
      valid: false,
      normalized: normalizeUsername(trimmed),
      reason: 'Use 3-24 lowercase letters, numbers, or underscores (_) only.',
    };
  }
  if (RESERVED_USERNAMES.has(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      reason: `@${trimmed} is reserved. Please pick a unique personal username.`,
    };
  }
  return { valid: true, normalized: trimmed };
}

export function isValidEmailAddress(raw?: string): boolean {
  const trimmed = (raw || '').trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}
