import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";

// We dynamically import from data.ts in dev, or it will be bundled in prod
import { INITIAL_MODULES, DEFAULT_OWNER } from "./src/data.js";

const app = express();
const PORT = 3000;

const CREDENTIAL_SALT = "studyverse-owner-sec-v2";
const DEFAULT_OWNER_ID = "owner";
// Salted SHA-256 hex digest for username "owner" + 4-digit Owner Password "8055"
const DEFAULT_OWNER_PASSWORD_HASH =
  "316769e08b458885f45f95cabfb7d0099b51211d39bf5515dcaa477c4bf84280";

// Persistent HMAC signing key across server restarts & Vercel serverless cold starts
const SESSION_HMAC_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash("sha256")
    .update(`${CREDENTIAL_SALT}:${DEFAULT_OWNER_PASSWORD_HASH}:session_hmac_v2`)
    .digest("hex");
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Hide Express header & attach baseline HTTP hardening + full CORS headers for Vercel / cross-origin frontends
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Range, Accept, Cache-Control, X-Requested-With"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Content-Length, Content-Range, Content-Disposition, Accept-Ranges, Content-Type"
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.setHeader("X-XSS-Protection", "1; mode=block");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

// Enable JSON body limit for gallery & chat media/document uploads (up to 50MB binary)
app.use(express.json({ limit: "65mb" }));

const STORE_PATH = process.env.VERCEL
  ? path.join("/tmp", "store.json")
  : path.join(process.cwd(), "store.json");

const CHAT_MEDIA_STORE_PATH = process.env.VERCEL
  ? path.join("/tmp", "chat_media_store.json")
  : path.join(process.cwd(), "chat_media_store.json");

const CHAT_MESSAGES_STORE_PATH = process.env.VERCEL
  ? path.join("/tmp", "chat_messages_store.json")
  : path.join(process.cwd(), "chat_messages_store.json");

interface StoredChatUser {
  userId: string;
  name: string;
  avatarUrl: string;
  createdAt: number;
  updatedAt: number;
  lastMessageText?: string;
  lastMessageAt?: number;
  lastMessageSenderRole?: "user" | "admin";
  unreadByAdmin?: number;
  unreadByUser?: number;
  adminLastReadAt?: number;
  userLastReadAt?: number;
  pinnedByAdmin?: boolean;
  pinnedAt?: number;
  isOnline?: boolean;
  lastSeenAt?: number;
  lastLeftAt?: number;
  visitCount?: number;
  totalTimeSpentSec?: number;
  lastSessionDurationSec?: number;
  deviceLabel?: string;
  timezone?: string;
  screenSize?: string;
  lastAction?: string;
  hasSetName?: boolean;
  wallpaperUrl?: string;
}

const INITIAL_STORE = {
  ownerConfig: DEFAULT_OWNER,
  modules: INITIAL_MODULES,
  chatUsers: [] as StoredChatUser[],
  updatedAt: 0,
};

// =========================================================================
// Security & Hashing Helpers
// =========================================================================
function hashCredentialNode(username: string, secret: string): string {
  return crypto
    .createHash("sha256")
    .update(`${CREDENTIAL_SALT}:${username.trim().toLowerCase()}:${secret.trim()}`)
    .digest("hex");
}

function safeEqualHexOrUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeWallpaperValueForServer(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 340000) return "";
  if (
    /^preset:[a-z0-9_-]{2,40}$/i.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  return "";
}

function sanitizeUserRolesForServer(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const clean: Record<string, { role: "user" | "vip" | "admin"; status: "active" | "disabled"; updatedAt: number }> = {};
  let count = 0;
  for (const [uid, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 2500) break;
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(uid)) continue;
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const role = obj.role === "admin" || obj.role === "vip" || obj.role === "user" ? obj.role : "user";
    const status = obj.status === "disabled" ? "disabled" : "active";
    const updatedAt = typeof obj.updatedAt === "number" && obj.updatedAt > 0 ? obj.updatedAt : Date.now();
    clean[uid] = { role, status, updatedAt };
    count++;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

function sanitizeOwnerConfigForPublic(cfg: any) {
  const src = cfg || {};
  const cleanTeam = Array.isArray(src.teamMembers)
    ? src.teamMembers.map((m: any) => ({
        id: m.id,
        userId: m.userId,
        name: m.name,
        active: m.active,
        createdAt: m.createdAt,
        ...(m.passwordHash ? { passwordHash: m.passwordHash } : {}),
      }))
    : [];

  const defaultWall = sanitizeWallpaperValueForServer(src.defaultChatWallpaperUrl);
  const cleanUserRoles = sanitizeUserRolesForServer(src.userRoles);

  return {
    name: src.name || "Owner_Official",
    avatarUrl: src.avatarUrl || "",
    title: src.title || "Platform Administrator & Creator",
    bio: src.bio || "",
    quote: src.quote || "",
    quoteAuthor: src.quoteAuthor || "",
    ownerId: (src.ownerId || DEFAULT_OWNER_ID).trim().toLowerCase(),
    ownerPasswordHash: src.ownerPasswordHash || DEFAULT_OWNER_PASSWORD_HASH,
    teamMembers: cleanTeam,
    ...(cleanUserRoles ? { userRoles: cleanUserRoles } : {}),
    ...(defaultWall ? { defaultChatWallpaperUrl: defaultWall } : {}),
  };
}

function sanitizeAvatarUrlForServer(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 340000) return "";
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return "";
}

function sanitizeChatDisplayName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 60);
}

function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

function clampSafeInt(raw: unknown, max: number): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) return undefined;
  return Math.min(Math.round(raw), max);
}

function isBotUserAgentOrDevice(uaHeader?: unknown, deviceLabel?: unknown): boolean {
  const ua = typeof uaHeader === "string" ? uaHeader : "";
  const dev = typeof deviceLabel === "string" ? deviceLabel : "";
  const combined = `${ua} ${dev}`;
  return /HeadlessChrome|PhantomJS|SlimerJS|Playwright|Puppeteer|Selenium|Googlebot|bingbot|YandexBot|Baiduspider|DuckDuckBot|Slurp|facebookexternalhit|WhatsApp|TelegramBot|Discordbot|Twitterbot|Slackbot|LinkedInBot|curl|wget|python-requests|axios|node-fetch|Lighthouse|Chrome-Lighthouse|Pingdom|UptimeRobot/i.test(
    combined
  );
}

function hasMoreThanTwoLetters(rawName: string): boolean {
  const clean = rawName.trim().replace(/\s+/g, " ");
  if (clean.length < 3) return false;
  const letters = clean.match(/[a-zA-Z\u00C0-\u024F\u0900-\u097F\u0980-\u0DFF\u4E00-\u9FFF]/g);
  return Boolean(letters && letters.length >= 3);
}

function isUnnamedOrBotChatUser(u: Partial<StoredChatUser>): boolean {
  if (!u) return true;
  if (u.pinnedByAdmin) return false;
  if (
    (typeof u.lastMessageAt === "number" && u.lastMessageAt > 0) ||
    (typeof u.lastMessageText === "string" && u.lastMessageText.trim().length > 0)
  ) {
    return false;
  }
  const cleanName = (u.name || "").trim();
  if (!hasMoreThanTwoLetters(cleanName)) return true;
  if (u.hasSetName === false) return true;
  if (/^(Visitor|Member|Guest|User)\s*[a-zA-Z0-9_-]*$/i.test(cleanName)) return true;
  return false;
}

function sanitizeStoredChatUsers(list: unknown): StoredChatUser[] {
  if (!Array.isArray(list)) return [];
  const byId = new Map<string, StoredChatUser>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rawId = typeof item.userId === "string" ? item.userId.trim() : "";
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(rawId)) continue;
    const name = sanitizeChatDisplayName(item.name);
    if (!name) continue;
    const avatarUrl = sanitizeAvatarUrlForServer(item.avatarUrl);
    const createdAt =
      typeof item.createdAt === "number" && item.createdAt > 0
        ? item.createdAt
        : Date.now();
    const updatedAt =
      typeof item.updatedAt === "number" && item.updatedAt > 0
        ? item.updatedAt
        : createdAt;

    const cleanEntry: StoredChatUser = {
      userId: rawId,
      name,
      avatarUrl,
      createdAt,
      updatedAt,
      ...(typeof item.isOnline === "boolean" ? { isOnline: item.isOnline } : {}),
      ...(typeof item.lastSeenAt === "number" && item.lastSeenAt >= 0
        ? { lastSeenAt: item.lastSeenAt }
        : {}),
      ...(typeof item.lastLeftAt === "number" && item.lastLeftAt >= 0
        ? { lastLeftAt: item.lastLeftAt }
        : {}),
      ...(clampSafeInt(item.visitCount, 1_000_000) !== undefined
        ? { visitCount: clampSafeInt(item.visitCount, 1_000_000) }
        : {}),
      ...(clampSafeInt(item.totalTimeSpentSec, 100_000_000) !== undefined
        ? { totalTimeSpentSec: clampSafeInt(item.totalTimeSpentSec, 100_000_000) }
        : {}),
      ...(clampSafeInt(item.lastSessionDurationSec, 1_000_000) !== undefined
        ? { lastSessionDurationSec: clampSafeInt(item.lastSessionDurationSec, 1_000_000) }
        : {}),
      ...(sanitizeShortText(item.deviceLabel, 80)
        ? { deviceLabel: sanitizeShortText(item.deviceLabel, 80) }
        : {}),
      ...(sanitizeShortText(item.timezone, 80)
        ? { timezone: sanitizeShortText(item.timezone, 80) }
        : {}),
      ...(sanitizeShortText(item.screenSize, 32)
        ? { screenSize: sanitizeShortText(item.screenSize, 32) }
        : {}),
      ...(sanitizeShortText(item.lastAction, 120)
        ? { lastAction: sanitizeShortText(item.lastAction, 120) }
        : {}),
      ...(typeof item.hasSetName === "boolean"
        ? { hasSetName: item.hasSetName }
        : {}),
      ...(sanitizeWallpaperValueForServer(item.wallpaperUrl)
        ? { wallpaperUrl: sanitizeWallpaperValueForServer(item.wallpaperUrl) }
        : {}),
      ...(sanitizeShortText(item.lastMessageText, 10000)
        ? { lastMessageText: sanitizeShortText(item.lastMessageText, 10000) }
        : {}),
      ...(typeof item.lastMessageAt === "number" && item.lastMessageAt > 0
        ? { lastMessageAt: item.lastMessageAt }
        : {}),
      ...(item.lastMessageSenderRole === "user" || item.lastMessageSenderRole === "admin"
        ? { lastMessageSenderRole: item.lastMessageSenderRole }
        : {}),
      ...(clampSafeInt(item.unreadByAdmin, 9999) !== undefined
        ? { unreadByAdmin: clampSafeInt(item.unreadByAdmin, 9999) }
        : {}),
      ...(clampSafeInt(item.unreadByUser, 9999) !== undefined
        ? { unreadByUser: clampSafeInt(item.unreadByUser, 9999) }
        : {}),
      ...(typeof item.adminLastReadAt === "number" && item.adminLastReadAt >= 0
        ? { adminLastReadAt: item.adminLastReadAt }
        : {}),
      ...(typeof item.userLastReadAt === "number" && item.userLastReadAt >= 0
        ? { userLastReadAt: item.userLastReadAt }
        : {}),
      ...(typeof item.pinnedByAdmin === "boolean"
        ? { pinnedByAdmin: item.pinnedByAdmin }
        : {}),
      ...(typeof item.pinnedAt === "number" && item.pinnedAt >= 0
        ? { pinnedAt: item.pinnedAt }
        : {}),
    };

    const prev = byId.get(rawId);
    if (!prev) {
      byId.set(rawId, cleanEntry);
    } else {
      const preferIncoming = updatedAt >= prev.updatedAt;
      byId.set(rawId, {
        ...prev,
        ...cleanEntry,
        userId: rawId,
        name: preferIncoming
          ? cleanEntry.hasSetName || !prev.hasSetName
            ? cleanEntry.name
            : prev.name
          : prev.name,
        avatarUrl: preferIncoming
          ? cleanEntry.avatarUrl || prev.avatarUrl
          : prev.avatarUrl || cleanEntry.avatarUrl,
        wallpaperUrl: preferIncoming
          ? cleanEntry.wallpaperUrl !== undefined
            ? cleanEntry.wallpaperUrl
            : prev.wallpaperUrl
          : prev.wallpaperUrl || cleanEntry.wallpaperUrl,
        createdAt: Math.min(prev.createdAt, cleanEntry.createdAt),
        updatedAt: Math.max(prev.updatedAt, cleanEntry.updatedAt),
        visitCount: Math.max(prev.visitCount || 0, cleanEntry.visitCount || 0),
        totalTimeSpentSec: Math.max(
          prev.totalTimeSpentSec || 0,
          cleanEntry.totalTimeSpentSec || 0
        ),
        hasSetName: Boolean(prev.hasSetName || cleanEntry.hasSetName),
      });
    }
  }

  return Array.from(byId.values())
    .filter((entry) => !isUnnamedOrBotChatUser(entry))
    .sort((a, b) => (b.lastSeenAt || b.updatedAt) - (a.lastSeenAt || a.updatedAt))
    .slice(0, 1000);
}

interface SessionPayload {
  role: "owner" | "team";
  userId: string;
  scope: "admin" | "super_profile";
  exp: number;
}

function signSessionToken(payload: Omit<SessionPayload, "exp">): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const fullPayload: SessionPayload = { ...payload, exp: expiresAt };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_HMAC_SECRET)
    .update(encoded)
    .digest("base64url");
  return { token: `${encoded}.${sig}`, expiresAt };
}

function verifySessionToken(authHeader?: string): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const raw = authHeader.slice(7).trim();
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_HMAC_SECRET)
    .update(encoded)
    .digest("base64url");
  if (!safeEqualHexOrUtf8(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.role !== "owner" && parsed.role !== "team") return null;
    return parsed;
  } catch {
    return null;
  }
}

// =========================================================================
// IP Brute-Force Rate Limiter
// =========================================================================
const authFailuresByIp = new Map<
  string,
  { count: number; lockedUntil: number }
>();

function getClientIp(req: express.Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) {
    return fwd.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

function checkIpLock(req: express.Request): number {
  const ip = getClientIp(req);
  const rec = authFailuresByIp.get(ip);
  if (!rec) return 0;
  const rem = rec.lockedUntil - Date.now();
  if (rem <= 0 && rec.lockedUntil > 0) {
    authFailuresByIp.delete(ip);
    return 0;
  }
  return rem > 0 ? rem : 0;
}

function recordIpFailure(req: express.Request): void {
  const ip = getClientIp(req);
  const prev = authFailuresByIp.get(ip) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  let lockMs = 0;
  if (nextCount >= 8) lockMs = 120_000;
  else if (nextCount >= 5) lockMs = 45_000;
  authFailuresByIp.set(ip, {
    count: nextCount,
    lockedUntil: lockMs > 0 ? Date.now() + lockMs : 0,
  });
}

function clearIpFailures(req: express.Request): void {
  authFailuresByIp.delete(getClientIp(req));
}

// =========================================================================
// Store Helpers (Atomic In-Memory Authoritative Cache + Disk Persistence)
// =========================================================================
let cachedStoreState: {
  ownerConfig: any;
  modules: any[];
  chatUsers: StoredChatUser[];
  updatedAt: number;
} | null = null;

function reconcileChatUsersWithMessages(
  users: StoredChatUser[],
  messagesMap: Map<string, ServerChatMessage[]>
): StoredChatUser[] {
  if (!messagesMap || messagesMap.size === 0) return users;
  const byId = new Map<string, StoredChatUser>();
  for (const u of users) {
    if (u && u.userId) {
      byId.set(u.userId, { ...u });
    }
  }

  for (const [chatId, msgs] of messagesMap.entries()) {
    if (!Array.isArray(msgs) || msgs.length === 0) continue;
    const lastMsg = msgs[msgs.length - 1];
    if (!lastMsg) continue;
    const existing = byId.get(chatId);
    if (existing) {
      const needsMsgUpdate =
        !existing.lastMessageText ||
        !existing.lastMessageAt ||
        lastMsg.createdAt > existing.lastMessageAt;
      if (needsMsgUpdate) {
        existing.lastMessageText = lastMsg.text;
        existing.lastMessageAt = lastMsg.createdAt;
        existing.lastMessageSenderRole = lastMsg.senderRole;
        existing.updatedAt = Math.max(existing.updatedAt || 0, lastMsg.createdAt);
      }
      if (
        existing.unreadByAdmin === undefined &&
        lastMsg.senderRole === "user"
      ) {
        const adminReadAt = existing.adminLastReadAt || 0;
        existing.unreadByAdmin = Math.min(
          9999,
          msgs.filter((m) => m.senderRole === "user" && m.createdAt > adminReadAt).length
        );
      }
      if (
        existing.unreadByUser === undefined &&
        lastMsg.senderRole === "admin"
      ) {
        const userReadAt = existing.userLastReadAt || 0;
        existing.unreadByUser = Math.min(
          9999,
          msgs.filter((m) => m.senderRole === "admin" && m.createdAt > userReadAt).length
        );
      }
      byId.set(chatId, existing);
    } else {
      const firstUserMsg = msgs.find((m) => m.senderRole === "user");
      const fallbackName =
        sanitizeChatDisplayName(firstUserMsg?.senderName) ||
        `Account ${chatId.slice(-5)}`;
      if (hasMoreThanTwoLetters(fallbackName)) {
        byId.set(chatId, {
          userId: chatId,
          name: fallbackName,
          avatarUrl: "",
          hasSetName: true,
          createdAt: msgs[0].createdAt || Date.now(),
          updatedAt: lastMsg.createdAt || Date.now(),
          lastMessageText: lastMsg.text,
          lastMessageAt: lastMsg.createdAt,
          lastMessageSenderRole: lastMsg.senderRole,
          unreadByAdmin:
            lastMsg.senderRole === "user"
              ? Math.min(9999, msgs.filter((m) => m.senderRole === "user").length)
              : 0,
          unreadByUser:
            lastMsg.senderRole === "admin"
              ? Math.min(9999, msgs.filter((m) => m.senderRole === "admin").length)
              : 0,
        });
      }
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) =>
      (b.lastMessageAt || b.lastSeenAt || b.updatedAt) -
      (a.lastMessageAt || a.lastSeenAt || a.updatedAt)
  );
}

function readStore() {
  if (cachedStoreState) {
    return {
      ...cachedStoreState,
      ownerConfig: sanitizeOwnerConfigForPublic(cachedStoreState.ownerConfig),
      chatUsers: reconcileChatUsersWithMessages(
        sanitizeStoredChatUsers(cachedStoreState.chatUsers),
        typeof chatMessagesByChatId !== "undefined" ? chatMessagesByChatId : new Map()
      ),
    };
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      cachedStoreState = {
        ...parsed,
        ownerConfig: sanitizeOwnerConfigForPublic(parsed.ownerConfig),
        modules: Array.isArray(parsed.modules) ? parsed.modules : INITIAL_MODULES,
        chatUsers: sanitizeStoredChatUsers(parsed.chatUsers),
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
      };
      return {
        ...cachedStoreState,
        chatUsers: reconcileChatUsersWithMessages(
          cachedStoreState.chatUsers,
          typeof chatMessagesByChatId !== "undefined" ? chatMessagesByChatId : new Map()
        ),
      };
    }
  } catch (err) {
    console.error("Error reading store.json:", err);
  }
  cachedStoreState = {
    ...INITIAL_STORE,
    ownerConfig: sanitizeOwnerConfigForPublic(INITIAL_STORE.ownerConfig),
    chatUsers: [],
  };
  return cachedStoreState;
}

function writeStore(data: any) {
  try {
    const cleanData = {
      ...data,
      ownerConfig: sanitizeOwnerConfigForPublic(data.ownerConfig),
      modules: Array.isArray(data.modules) ? data.modules : INITIAL_MODULES,
      chatUsers: reconcileChatUsersWithMessages(
        sanitizeStoredChatUsers(data.chatUsers),
        typeof chatMessagesByChatId !== "undefined" ? chatMessagesByChatId : new Map()
      ),
      updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : Date.now(),
    };
    cachedStoreState = cleanData;
    fs.writeFileSync(STORE_PATH, JSON.stringify(cleanData, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error("Error writing store.json:", err);
    return false;
  }
}

function verifyOwnerPasswordAgainstStore(
  store: any,
  username: string | undefined,
  password: string | undefined
): boolean {
  if (!username || !password) return false;
  const expectedId = (store.ownerConfig?.ownerId || DEFAULT_OWNER_ID)
    .trim()
    .toLowerCase();
  if (!safeEqualHexOrUtf8(username.trim().toLowerCase(), expectedId)) {
    return false;
  }
  const storedHash =
    store.ownerConfig?.ownerPasswordHash || DEFAULT_OWNER_PASSWORD_HASH;
  const candidateHash = hashCredentialNode(expectedId, password);
  return safeEqualHexOrUtf8(candidateHash, storedHash);
}

function verifyTeamMemberAgainstStore(
  store: any,
  userId: string | undefined,
  password: string | undefined
): any | null {
  if (!userId || !password) return null;
  const cleanId = userId.trim().toLowerCase();
  const team = Array.isArray(store.ownerConfig?.teamMembers)
    ? store.ownerConfig.teamMembers
    : [];
  const candidateHash = hashCredentialNode(cleanId, password);
  return (
    team.find((m: any) => {
      if (m.active === false) return false;
      if ((m.userId || "").trim().toLowerCase() !== cleanId) return false;
      if (m.passwordHash && safeEqualHexOrUtf8(candidateHash, m.passwordHash)) {
        return true;
      }
      if (m.password && safeEqualHexOrUtf8(password.trim(), m.password)) {
        return true;
      }
      return false;
    }) || null
  );
}

function authorizeRequest(
  req: express.Request,
  store: any,
  requireOwner: boolean
): { ok: boolean; role?: "owner" | "team" } {
  const tokenPayload = verifySessionToken(req.headers.authorization);
  if (tokenPayload) {
    if (requireOwner && tokenPayload.role !== "owner") {
      return { ok: false };
    }
    return { ok: true, role: tokenPayload.role };
  }

  const { userId, password } = req.body || {};
  if (verifyOwnerPasswordAgainstStore(store, userId, password)) {
    return { ok: true, role: "owner" };
  }
  if (!requireOwner) {
    const member = verifyTeamMemberAgainstStore(store, userId, password);
    if (member) return { ok: true, role: "team" };
  }
  return { ok: false };
}

// =========================================================================
// Public API (Secrets Stripped)
// =========================================================================
app.get("/api/config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const store = readStore();
  res.json({
    ownerConfig: sanitizeOwnerConfigForPublic(store.ownerConfig),
    modules: store.modules || [],
    updatedAt: store.updatedAt || 0,
  });
});

const isAuthorizedChatId = (id: string): boolean =>
  /^admin_[a-z0-9_-]{1,64}$/.test(id.trim());

// =========================================================================
// Direct Chat Member Registry (Dual-Synced Backup Alongside Firestore)
// =========================================================================
app.post("/api/chat-users/register", (req, res) => {
  const {
    userId,
    name,
    avatarUrl,
    createdAt,
    updatedAt,
    isOnline,
    lastSeenAt,
    lastLeftAt,
    visitCount,
    totalTimeSpentSec,
    lastSessionDurationSec,
    deviceLabel,
    timezone,
    screenSize,
    lastAction,
    hasSetName,
  } = req.body || {};
  const cleanId = typeof userId === "string" ? userId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ success: false, error: "Invalid userId" });
  }

  if (!isAuthorizedChatId(cleanId)) {
    return res.json({ success: true, ignored: true });
  }

  if (isBotUserAgentOrDevice(req.headers["user-agent"], deviceLabel)) {
    return res.json({ success: true, ignored: true });
  }

  const cleanName = sanitizeChatDisplayName(name).replace(/\s+/g, " ");
  if (
    !hasMoreThanTwoLetters(cleanName) ||
    hasSetName !== true ||
    /^(Visitor|Member|Guest|User)\s*[a-zA-Z0-9_-]*$/i.test(cleanName)
  ) {
    return res.json({ success: true, ignored: true });
  }

  const safeAvatar = sanitizeAvatarUrlForServer(avatarUrl);
  const now = Date.now();
  const safeCreatedAt =
    typeof createdAt === "number" && createdAt > 0 ? createdAt : now;
  const safeUpdatedAt =
    typeof updatedAt === "number" && updatedAt > 0 ? updatedAt : now;

  const store = readStore();
  const currentList: StoredChatUser[] = Array.isArray(store.chatUsers)
    ? store.chatUsers
    : [];
  const existingIdx = currentList.findIndex((u) => u.userId === cleanId);

  let savedUser: StoredChatUser;
  if (existingIdx >= 0) {
    const prev = currentList[existingIdx];
    const nextHasSetName =
      typeof hasSetName === "boolean" ? hasSetName : Boolean(prev.hasSetName ?? true);
    savedUser = {
      ...prev,
      userId: cleanId,
      name: nextHasSetName || !prev.hasSetName ? cleanName : prev.name,
      avatarUrl: safeAvatar || prev.avatarUrl || "",
      createdAt: Math.min(prev.createdAt || safeCreatedAt, safeCreatedAt),
      updatedAt: Math.max(prev.updatedAt || 0, safeUpdatedAt, now),
      isOnline: typeof isOnline === "boolean" ? isOnline : prev.isOnline ?? true,
      lastSeenAt:
        typeof lastSeenAt === "number" && lastSeenAt > 0
          ? Math.max(prev.lastSeenAt || 0, lastSeenAt)
          : prev.lastSeenAt || now,
      ...(typeof lastLeftAt === "number" && lastLeftAt > 0
        ? { lastLeftAt: Math.max(prev.lastLeftAt || 0, lastLeftAt) }
        : {}),
      visitCount: Math.max(
        prev.visitCount || 0,
        clampSafeInt(visitCount, 1_000_000) || 1
      ),
      totalTimeSpentSec: Math.max(
        prev.totalTimeSpentSec || 0,
        clampSafeInt(totalTimeSpentSec, 100_000_000) || 0
      ),
      ...(clampSafeInt(lastSessionDurationSec, 1_000_000) !== undefined
        ? { lastSessionDurationSec: clampSafeInt(lastSessionDurationSec, 1_000_000) }
        : {}),
      deviceLabel: sanitizeShortText(deviceLabel, 80) || prev.deviceLabel,
      timezone: sanitizeShortText(timezone, 80) || prev.timezone,
      screenSize: sanitizeShortText(screenSize, 32) || prev.screenSize,
      lastAction: sanitizeShortText(lastAction, 120) || prev.lastAction,
      hasSetName: nextHasSetName,
    };
    currentList[existingIdx] = savedUser;
  } else {
    savedUser = {
      userId: cleanId,
      name: cleanName,
      avatarUrl: safeAvatar,
      createdAt: safeCreatedAt,
      updatedAt: safeUpdatedAt,
      isOnline: typeof isOnline === "boolean" ? isOnline : true,
      lastSeenAt: typeof lastSeenAt === "number" && lastSeenAt > 0 ? lastSeenAt : now,
      ...(typeof lastLeftAt === "number" && lastLeftAt > 0 ? { lastLeftAt } : {}),
      visitCount: clampSafeInt(visitCount, 1_000_000) || 1,
      totalTimeSpentSec: clampSafeInt(totalTimeSpentSec, 100_000_000) || 0,
      ...(clampSafeInt(lastSessionDurationSec, 1_000_000) !== undefined
        ? { lastSessionDurationSec: clampSafeInt(lastSessionDurationSec, 1_000_000) }
        : {}),
      ...(sanitizeShortText(deviceLabel, 80)
        ? { deviceLabel: sanitizeShortText(deviceLabel, 80) }
        : {}),
      ...(sanitizeShortText(timezone, 80)
        ? { timezone: sanitizeShortText(timezone, 80) }
        : {}),
      ...(sanitizeShortText(screenSize, 32)
        ? { screenSize: sanitizeShortText(screenSize, 32) }
        : {}),
      ...(sanitizeShortText(lastAction, 120)
        ? { lastAction: sanitizeShortText(lastAction, 120) }
        : {}),
      hasSetName: typeof hasSetName === "boolean" ? hasSetName : true,
    };
    currentList.unshift(savedUser);
  }

  store.chatUsers = sanitizeStoredChatUsers(currentList);
  writeStore(store);

  broadcastChatStreamEvent(cleanId, {
    type: "status",
    chatId: cleanId,
    userStatus: savedUser,
  });

  return res.json({ success: true, user: savedUser });
});

app.post(
  "/api/chat-users/telemetry",
  express.text({ type: "text/plain", limit: "64kb" }),
  (req, res) => {
    let payload: any = req.body;
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        return res.status(400).json({ success: false, error: "Invalid JSON" });
      }
    }
    const {
      userId,
      name,
      avatarUrl,
      event,
      sessionDurationSec,
      totalTimeSpentSec,
      visitCount,
      lastAction,
      deviceLabel,
      timezone,
      screenSize,
      hasSetName,
      createdAt,
    } = payload || {};

    const cleanId = typeof userId === "string" ? userId.trim() : "";
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
      return res.status(400).json({ success: false, error: "Invalid userId" });
    }

    if (!isAuthorizedChatId(cleanId)) {
      return res.json({ success: true, ignored: true });
    }

    if (isBotUserAgentOrDevice(req.headers["user-agent"], deviceLabel)) {
      return res.json({ success: true, ignored: true });
    }

    const cleanSubmittedName = sanitizeChatDisplayName(name).replace(/\s+/g, " ");
    if (
      hasSetName !== true ||
      !hasMoreThanTwoLetters(cleanSubmittedName) ||
      /^(Visitor|Member|Guest|User)\s*[a-zA-Z0-9_-]*$/i.test(cleanSubmittedName)
    ) {
      return res.json({ success: true, ignored: true });
    }

    const now = Date.now();
    const evt =
      event === "leave" || event === "action" || event === "enter" ? event : "enter";
    const safeName = cleanSubmittedName;
    const safeAvatar = sanitizeAvatarUrlForServer(avatarUrl);
    const safeSessionDur = clampSafeInt(sessionDurationSec, 1_000_000);
    const safeTotalTime = clampSafeInt(totalTimeSpentSec, 100_000_000);
    const safeVisitCount = clampSafeInt(visitCount, 1_000_000);

    const store = readStore();
    const currentList: StoredChatUser[] = Array.isArray(store.chatUsers)
      ? store.chatUsers
      : [];
    const idx = currentList.findIndex((u) => u.userId === cleanId);

    if (idx >= 0) {
      const prev = currentList[idx];
      const nextHasSetName = Boolean(prev.hasSetName || hasSetName);
      const updated: StoredChatUser = {
        ...prev,
        userId: cleanId,
        name:
          hasSetName && sanitizeChatDisplayName(name)
            ? sanitizeChatDisplayName(name)
            : prev.name || safeName,
        avatarUrl: safeAvatar || prev.avatarUrl || "",
        createdAt: prev.createdAt || (typeof createdAt === "number" && createdAt > 0 ? createdAt : now),
        updatedAt: now,
        isOnline: evt !== "leave",
        lastSeenAt: evt === "leave" ? prev.lastSeenAt || now : now,
        lastLeftAt: evt === "leave" ? now : prev.lastLeftAt,
        visitCount:
          safeVisitCount !== undefined
            ? Math.max(prev.visitCount || 0, safeVisitCount)
            : evt === "enter"
            ? (prev.visitCount || 0) + 1
            : prev.visitCount || 1,
        totalTimeSpentSec:
          safeTotalTime !== undefined
            ? Math.max(prev.totalTimeSpentSec || 0, safeTotalTime)
            : (prev.totalTimeSpentSec || 0) + (evt === "leave" && safeSessionDur ? safeSessionDur : 0),
        ...(safeSessionDur !== undefined
          ? { lastSessionDurationSec: safeSessionDur }
          : {}),
        deviceLabel: sanitizeShortText(deviceLabel, 80) || prev.deviceLabel,
        timezone: sanitizeShortText(timezone, 80) || prev.timezone,
        screenSize: sanitizeShortText(screenSize, 32) || prev.screenSize,
        lastAction:
          sanitizeShortText(lastAction, 120) ||
          (evt === "leave" ? "Left Site" : evt === "enter" ? "Entered Site" : prev.lastAction),
        hasSetName: nextHasSetName,
      };
      currentList[idx] = updated;
    } else {
      currentList.unshift({
        userId: cleanId,
        name: safeName,
        avatarUrl: safeAvatar,
        createdAt: typeof createdAt === "number" && createdAt > 0 ? createdAt : now,
        updatedAt: now,
        isOnline: evt !== "leave",
        lastSeenAt: now,
        ...(evt === "leave" ? { lastLeftAt: now } : {}),
        visitCount: safeVisitCount || 1,
        totalTimeSpentSec: safeTotalTime || safeSessionDur || 0,
        ...(safeSessionDur !== undefined
          ? { lastSessionDurationSec: safeSessionDur }
          : {}),
        ...(sanitizeShortText(deviceLabel, 80)
          ? { deviceLabel: sanitizeShortText(deviceLabel, 80) }
          : {}),
        ...(sanitizeShortText(timezone, 80)
          ? { timezone: sanitizeShortText(timezone, 80) }
          : {}),
        ...(sanitizeShortText(screenSize, 32)
          ? { screenSize: sanitizeShortText(screenSize, 32) }
          : {}),
        lastAction:
          sanitizeShortText(lastAction, 120) ||
          (evt === "leave" ? "Left Site" : "Entered Site"),
        hasSetName: Boolean(hasSetName),
      });
    }

    store.chatUsers = sanitizeStoredChatUsers(currentList);
    writeStore(store);

    const updatedUser = store.chatUsers.find((u: StoredChatUser) => u.userId === cleanId);
    if (updatedUser) {
      broadcastChatStreamEvent(cleanId, {
        type: "status",
        chatId: cleanId,
        userStatus: updatedUser,
      });
    }

    return res.json({ success: true });
  }
);

app.get("/api/chat-users", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const tokenPayload = verifySessionToken(req.headers.authorization);
  if (!tokenPayload || tokenPayload.role !== "owner") {
    return res
      .status(401)
      .json({ error: "Unauthorized: Owner Super Profile token required" });
  }
  const store = readStore();
  const filteredUsers = (Array.isArray(store.chatUsers) ? store.chatUsers : []).filter(
    (u: StoredChatUser) => isAuthorizedChatId(u.userId)
  );
  return res.json({
    success: true,
    users: filteredUsers,
  });
});

app.delete("/api/chat-users/:userId", (req, res) => {
  const tokenPayload = verifySessionToken(req.headers.authorization);
  if (!tokenPayload || tokenPayload.role !== "owner") {
    return res
      .status(401)
      .json({ error: "Unauthorized: Owner session required" });
  }
  const rawId = typeof req.params.userId === "string" ? req.params.userId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(rawId)) {
    return res.status(400).json({ error: "Invalid userId" });
  }

  const store = readStore();
  const prevList: StoredChatUser[] = Array.isArray(store.chatUsers) ? store.chatUsers : [];
  store.chatUsers = prevList.filter((u) => u.userId !== rawId);
  writeStore(store);

  return res.json({ success: true, deletedUserId: rawId });
});

app.post("/api/chat-users/purge-unnamed", (req, res) => {
  const tokenPayload = verifySessionToken(req.headers.authorization);
  if (!tokenPayload || tokenPayload.role !== "owner") {
    return res
      .status(401)
      .json({ error: "Unauthorized: Owner session required" });
  }

  const includeZeroMessageLinux = Boolean(req.body?.includeZeroMessageLinux);
  const store = readStore();
  const prevList: StoredChatUser[] = Array.isArray(store.chatUsers) ? store.chatUsers : [];
  const kept = prevList.filter((u) => {
    if (isUnnamedOrBotChatUser(u)) return false;
    if (
      includeZeroMessageLinux &&
      typeof u.deviceLabel === "string" &&
      /\bLinux\b/i.test(u.deviceLabel)
    ) {
      return false;
    }
    return true;
  });

  const removedCount = prevList.length - kept.length;
  store.chatUsers = sanitizeStoredChatUsers(kept);
  writeStore(store);

  return res.json({ success: true, removedCount });
});

// =========================================================================
// Server-Side Direct Chat Messages & Realtime Fallback Store
// =========================================================================
interface ServerChatMessage {
  id: string;
  senderRole: "user" | "admin";
  senderName: string;
  text: string;
  createdAt: number;
  mediaId?: string;
  mediaType?: "image" | "file";
  mediaName?: string;
  mediaMimeType?: string;
  mediaSize?: number;
  mediaUrl?: string;
}

const chatMessagesByChatId = new Map<string, ServerChatMessage[]>();

function loadPersistedChatMessages(): void {
  try {
    if (fs.existsSync(CHAT_MESSAGES_STORE_PATH)) {
      const raw = fs.readFileSync(CHAT_MESSAGES_STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const [chatId, list] of Object.entries(parsed)) {
          if (/^[a-zA-Z0-9_-]{3,128}$/.test(chatId) && Array.isArray(list)) {
            chatMessagesByChatId.set(chatId, list as ServerChatMessage[]);
          }
        }
      }
    }
  } catch {
    // ignore corrupt messages store
  }
}

function savePersistedChatMessages(): void {
  try {
    const obj: Record<string, ServerChatMessage[]> = {};
    for (const [chatId, list] of chatMessagesByChatId.entries()) {
      obj[chatId] = list.slice(-1000);
    }
    fs.writeFileSync(CHAT_MESSAGES_STORE_PATH, JSON.stringify(obj), "utf8");
  } catch {
    // ignore write error
  }
}

loadPersistedChatMessages();

// =========================================================================
// Ultra-Fast Real-Time SSE (Server-Sent Events) Hub for <10ms Chat Push
// =========================================================================
const chatStreamClientsByChatId = new Map<string, Set<express.Response>>();
const inboxStreamClients = new Set<express.Response>();

function broadcastChatStreamEvent(chatId: string, payload: Record<string, any>): void {
  const dataStr = `data: ${JSON.stringify(payload)}\n\n`;
  const threadClients = chatStreamClientsByChatId.get(chatId);
  if (threadClients && threadClients.size > 0) {
    for (const res of Array.from(threadClients)) {
      try {
        res.write(dataStr);
      } catch {
        threadClients.delete(res);
      }
    }
  }
  if (inboxStreamClients.size > 0) {
    for (const res of Array.from(inboxStreamClients)) {
      try {
        res.write(dataStr);
      } catch {
        inboxStreamClients.delete(res);
      }
    }
  }
}

app.get("/api/chat-stream/:chatId", (req, res) => {
  const cleanId =
    typeof req.params.chatId === "string" ? req.params.chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).end();
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let set = chatStreamClientsByChatId.get(cleanId);
  if (!set) {
    set = new Set();
    chatStreamClientsByChatId.set(cleanId, set);
  }
  set.add(res);

  // Send initial snapshot immediately upon connection
  const msgs = (chatMessagesByChatId.get(cleanId) || []).slice(-1000);
  const store = readStore();
  const userStatus =
    (Array.isArray(store.chatUsers) ? store.chatUsers : []).find(
      (u: StoredChatUser) => u.userId === cleanId
    ) || null;
  res.write(
    `data: ${JSON.stringify({
      type: "snapshot",
      chatId: cleanId,
      messages: msgs,
      userStatus,
    })}\n\n`
  );

  const keepAliveTimer = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAliveTimer);
    }
  }, 20000);

  req.on("close", () => {
    clearInterval(keepAliveTimer);
    const currentSet = chatStreamClientsByChatId.get(cleanId);
    if (currentSet) {
      currentSet.delete(res);
      if (currentSet.size === 0) {
        chatStreamClientsByChatId.delete(cleanId);
      }
    }
  });
});

app.get("/api/chat-inbox-stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  inboxStreamClients.add(res);
  res.write(`data: ${JSON.stringify({ type: "connected", ts: Date.now() })}\n\n`);

  const keepAliveTimer = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAliveTimer);
    }
  }, 20000);

  req.on("close", () => {
    clearInterval(keepAliveTimer);
    inboxStreamClients.delete(res);
  });
});

app.get("/api/chat-users/status/:userId", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const cleanId =
    typeof req.params.userId === "string" ? req.params.userId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid userId" });
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }
  const store = readStore();
  const found =
    (Array.isArray(store.chatUsers) ? store.chatUsers : []).find(
      (u: StoredChatUser) => u.userId === cleanId
    ) || null;
  return res.json({ success: true, user: found });
});

app.post("/api/chat-users/read", (req, res) => {
  const { chatId, readerRole, latestPeerMessageAt } = req.body || {};
  const cleanId = typeof chatId === "string" ? chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid chatId" });
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }
  const store = readStore();
  const list: StoredChatUser[] = Array.isArray(store.chatUsers)
    ? store.chatUsers
    : [];
  const idx = list.findIndex((u) => u.userId === cleanId);
  if (idx >= 0) {
    const prev = list[idx];
    const watermark = Math.max(
      Date.now(),
      typeof latestPeerMessageAt === "number" ? latestPeerMessageAt : 0
    );
    if (readerRole === "admin") {
      list[idx] = {
        ...prev,
        unreadByAdmin: 0,
        adminLastReadAt: Math.max(prev.adminLastReadAt || 0, watermark),
      };
    } else {
      list[idx] = {
        ...prev,
        unreadByUser: 0,
        userLastReadAt: Math.max(prev.userLastReadAt || 0, watermark),
      };
    }
    store.chatUsers = list;
    writeStore(store);
    broadcastChatStreamEvent(cleanId, {
      type: "status",
      chatId: cleanId,
      userStatus: list[idx],
    });
  }
  return res.json({ success: true });
});

app.post("/api/chat-users/meta", (req, res) => {
  const { chatId, pinnedByAdmin, wallpaperUrl, fallbackName, avatarUrl } =
    req.body || {};
  const cleanId = typeof chatId === "string" ? chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid chatId" });
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }
  const now = Date.now();
  const store = readStore();
  const list: StoredChatUser[] = Array.isArray(store.chatUsers)
    ? store.chatUsers
    : [];
  const idx = list.findIndex((u) => u.userId === cleanId);
  let updatedEntry: StoredChatUser;
  if (idx >= 0) {
    const prev = list[idx];
    updatedEntry = {
      ...prev,
      updatedAt: now,
      ...(typeof pinnedByAdmin === "boolean"
        ? {
            pinnedByAdmin,
            pinnedAt: pinnedByAdmin ? now : 0,
          }
        : {}),
      ...(typeof wallpaperUrl === "string"
        ? { wallpaperUrl: sanitizeWallpaperValueForServer(wallpaperUrl) }
        : {}),
    };
    list[idx] = updatedEntry;
  } else {
    const safeName =
      sanitizeChatDisplayName(fallbackName) || `Account ${cleanId.slice(-5)}`;
    updatedEntry = {
      userId: cleanId,
      name: safeName,
      avatarUrl: sanitizeAvatarUrlForServer(avatarUrl),
      hasSetName: true,
      createdAt: now,
      updatedAt: now,
      ...(typeof pinnedByAdmin === "boolean"
        ? { pinnedByAdmin, pinnedAt: pinnedByAdmin ? now : 0 }
        : {}),
      ...(typeof wallpaperUrl === "string"
        ? { wallpaperUrl: sanitizeWallpaperValueForServer(wallpaperUrl) }
        : {}),
    };
    list.unshift(updatedEntry);
  }
  store.chatUsers = list;
  writeStore(store);
  broadcastChatStreamEvent(cleanId, {
    type: "status",
    chatId: cleanId,
    userStatus: updatedEntry,
  });
  return res.json({ success: true });
});

app.get("/api/chat-messages/:chatId", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const cleanId =
    typeof req.params.chatId === "string" ? req.params.chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid chatId" });
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }
  const msgs = (chatMessagesByChatId.get(cleanId) || []).slice(-1000);
  const store = readStore();
  const userStatus =
    (Array.isArray(store.chatUsers) ? store.chatUsers : []).find(
      (u: StoredChatUser) => u.userId === cleanId
    ) || null;
  return res.json({
    success: true,
    messages: msgs,
    userStatus,
  });
});

app.post("/api/chat-messages/:chatId", (req, res) => {
  const cleanId =
    typeof req.params.chatId === "string" ? req.params.chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid chatId" });
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }
  const { message, userFallbackProfile } = req.body || {};
  if (!message || typeof message.id !== "string") {
    return res.status(400).json({ error: "Invalid message payload" });
  }

  const now = Date.now();
  const cleanRole: "user" | "admin" =
    message.senderRole === "admin" ? "admin" : "user";
  const cleanSenderName =
    sanitizeChatDisplayName(message.senderName) ||
    (cleanRole === "admin" ? "Owner" : "Student");
  const cleanText = sanitizeShortText(message.text, 10000);
  if (!cleanText && !message.mediaId) {
    return res.status(400).json({ error: "Empty message" });
  }

  const msgObj: ServerChatMessage = {
    id: sanitizeShortText(message.id, 128),
    senderRole: cleanRole,
    senderName: cleanSenderName,
    text: cleanText || "Attachment",
    createdAt:
      typeof message.createdAt === "number" && message.createdAt > 0
        ? message.createdAt
        : now,
  };

  if (typeof message.mediaId === "string" && message.mediaId.trim()) {
    if (message.mediaType === "video" || message.mediaType === "audio") {
      return res.status(400).json({
        error: "Only image and document attachments are allowed in Direct Chat",
      });
    }
    const rawSize = Number(message.mediaSize || 0);
    if (Number.isFinite(rawSize) && rawSize > 8_388_608) {
      return res.status(413).json({
        error: "Attachment exceeds 8 MB maximum size limit",
      });
    }
    msgObj.mediaId = sanitizeShortText(message.mediaId, 128);
    msgObj.mediaType = message.mediaType === "image" ? "image" : "file";
    msgObj.mediaName = sanitizeShortText(message.mediaName || "attachment", 160);
    msgObj.mediaMimeType = sanitizeShortText(
      message.mediaMimeType || "application/octet-stream",
      100
    );
    msgObj.mediaSize = clampSafeInt(message.mediaSize, 8_388_608) || 0;
    if (
      typeof message.mediaUrl === "string" &&
      message.mediaUrl.length > 0 &&
      message.mediaUrl.length <= 700_000
    ) {
      msgObj.mediaUrl = message.mediaUrl;
    }
  }

  const existingMsgs = chatMessagesByChatId.get(cleanId) || [];
  if (!existingMsgs.some((m) => m.id === msgObj.id)) {
    existingMsgs.push(msgObj);
    existingMsgs.sort((a, b) => a.createdAt - b.createdAt);
    chatMessagesByChatId.set(cleanId, existingMsgs.slice(-1000));
    savePersistedChatMessages();
  }

  // Also update user inbox entry in store.chatUsers
  const store = readStore();
  const list: StoredChatUser[] = Array.isArray(store.chatUsers)
    ? store.chatUsers
    : [];
  const idx = list.findIndex((u) => u.userId === cleanId);
  let updatedUserEntry: StoredChatUser;
  if (idx >= 0) {
    const prev = list[idx];
    updatedUserEntry = {
      ...prev,
      updatedAt: msgObj.createdAt,
      lastMessageText: msgObj.text,
      lastMessageAt: msgObj.createdAt,
      lastMessageSenderRole: cleanRole,
      unreadByAdmin:
        cleanRole === "user"
          ? Math.min(9999, (prev.unreadByAdmin || 0) + 1)
          : 0,
      unreadByUser:
        cleanRole === "admin"
          ? Math.min(9999, (prev.unreadByUser || 0) + 1)
          : 0,
      ...(cleanRole === "admin"
        ? { adminLastReadAt: msgObj.createdAt }
        : { userLastReadAt: msgObj.createdAt }),
    };
    list[idx] = updatedUserEntry;
  } else {
    const fallbackName =
      sanitizeChatDisplayName(userFallbackProfile?.name) ||
      (cleanRole === "user" ? cleanSenderName : `Account ${cleanId.slice(-5)}`);
    updatedUserEntry = {
      userId: cleanId,
      name: fallbackName,
      avatarUrl: sanitizeAvatarUrlForServer(userFallbackProfile?.avatarUrl),
      hasSetName: true,
      createdAt:
        typeof userFallbackProfile?.createdAt === "number" &&
        userFallbackProfile.createdAt > 0
          ? userFallbackProfile.createdAt
          : msgObj.createdAt,
      updatedAt: msgObj.createdAt,
      lastMessageText: msgObj.text,
      lastMessageAt: msgObj.createdAt,
      lastMessageSenderRole: cleanRole,
      unreadByAdmin: cleanRole === "user" ? 1 : 0,
      unreadByUser: cleanRole === "admin" ? 1 : 0,
      ...(cleanRole === "admin"
        ? { adminLastReadAt: msgObj.createdAt }
        : { userLastReadAt: msgObj.createdAt }),
    };
    list.unshift(updatedUserEntry);
  }
  store.chatUsers = list;
  writeStore(store);

  broadcastChatStreamEvent(cleanId, {
    type: "message",
    chatId: cleanId,
    message: msgObj,
    userStatus: updatedUserEntry,
  });

  return res.json({ success: true, message: msgObj });
});

app.delete("/api/chat-messages/:chatId", (req, res) => {
  const cleanId =
    typeof req.params.chatId === "string" ? req.params.chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid chatId" });
  }
  if (!isAuthorizedChatId(cleanId)) {
    return res
      .status(403)
      .json({ error: "Direct Chat is restricted to authorized member only" });
  }
  const mode = req.query.mode === "admin_delete" ? "admin_delete" : "sender_clear";
  chatMessagesByChatId.delete(cleanId);
  savePersistedChatMessages();

  const store = readStore();
  const list: StoredChatUser[] = Array.isArray(store.chatUsers)
    ? store.chatUsers
    : [];
  let updatedUserEntry: StoredChatUser | null = null;
  if (mode === "admin_delete") {
    store.chatUsers = list.filter((u) => u.userId !== cleanId);
  } else {
    const idx = list.findIndex((u) => u.userId === cleanId);
    if (idx >= 0) {
      const prev = list[idx];
      delete prev.lastMessageText;
      delete prev.lastMessageAt;
      delete prev.lastMessageSenderRole;
      prev.unreadByAdmin = 0;
      prev.unreadByUser = 0;
      prev.adminLastReadAt = 0;
      prev.userLastReadAt = 0;
      prev.updatedAt = Date.now();
      list[idx] = prev;
      updatedUserEntry = prev;
    }
    store.chatUsers = list;
  }
  writeStore(store);

  broadcastChatStreamEvent(cleanId, {
    type: "cleared",
    chatId: cleanId,
    mode,
    userStatus: updatedUserEntry,
  });

  return res.json({ success: true });
});

// =========================================================================
// Chat Media Relay & Disk-Backed Binary Streaming (/api/chat-media)
// =========================================================================
interface RelayMediaItem {
  mediaId: string;
  chatId: string;
  mediaType: "image" | "file";
  mimeType: string;
  fileName: string;
  fileSize: number;
  dataUrl: string;
  createdAt: number;
}

interface BinaryMediaMeta {
  mediaId: string;
  chatId: string;
  mediaType: "image" | "file";
  mimeType: string;
  fileName: string;
  fileSize: number;
  filePath: string;
  createdAt: number;
}

const CHAT_MEDIA_BINARY_DIR = process.env.VERCEL
  ? path.join("/tmp", "studyverse_chat_media")
  : path.join(process.cwd(), ".chat_media_binary");
const CHAT_MEDIA_BINARY_INDEX_PATH = path.join(
  CHAT_MEDIA_BINARY_DIR,
  "index.json"
);
const DOWNLOAD_RELAY_BINARY_DIR = path.join("/tmp", "studyverse_download_relay");

try {
  fs.mkdirSync(CHAT_MEDIA_BINARY_DIR, { recursive: true });
} catch {
  // ignore
}

try {
  fs.mkdirSync(DOWNLOAD_RELAY_BINARY_DIR, { recursive: true });
} catch {
  // ignore
}

const chatMediaRelayMap = new Map<string, RelayMediaItem>();
const chatMediaBinaryMap = new Map<string, BinaryMediaMeta>();

function loadPersistedChatMedia(): void {
  try {
    if (fs.existsSync(CHAT_MEDIA_STORE_PATH)) {
      const raw = fs.readFileSync(CHAT_MEDIA_STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            item &&
            typeof item.mediaId === "string" &&
            typeof item.dataUrl === "string"
          ) {
            chatMediaRelayMap.set(item.mediaId, item);
          }
        }
      }
    }
  } catch {
    // ignore corrupt cache file
  }

  try {
    if (fs.existsSync(CHAT_MEDIA_BINARY_INDEX_PATH)) {
      const raw = fs.readFileSync(CHAT_MEDIA_BINARY_INDEX_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            item &&
            typeof item.mediaId === "string" &&
            typeof item.filePath === "string" &&
            fs.existsSync(item.filePath)
          ) {
            chatMediaBinaryMap.set(item.mediaId, item);
          }
        }
      }
    }
  } catch {
    // ignore corrupt binary index file
  }
}

function savePersistedChatMedia(): void {
  try {
    // Persist recent items whose dataUrl is <= 2MB each so disk stays fast
    const serializable = Array.from(chatMediaRelayMap.values())
      .filter((item) => item.dataUrl.length <= 2_500_000)
      .slice(-30);
    fs.writeFileSync(
      CHAT_MEDIA_STORE_PATH,
      JSON.stringify(serializable),
      "utf8"
    );
  } catch {
    // ignore disk write errors
  }
}

function saveBinaryMediaIndex(): void {
  try {
    const entries = Array.from(chatMediaBinaryMap.values()).slice(-120);
    fs.writeFileSync(
      CHAT_MEDIA_BINARY_INDEX_PATH,
      JSON.stringify(entries),
      "utf8"
    );
  } catch {
    // ignore index write errors
  }
}

function safeUnlinkFile(filePath?: string): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore
  }
}

loadPersistedChatMedia();

function sanitizeDownloadFileName(raw: unknown): string {
  const str = typeof raw === "string" ? raw : "";
  const cleaned = str
    .replace(/[\u0000-\u001F\u007F"\\/:*?<>|]/g, "_")
    .trim()
    .slice(0, 160);
  return cleaned || "download";
}

function toAsciiHeaderFileName(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]|["\\;]/g, "_").trim();
  return ascii || "download";
}

function buildContentDispositionValue(
  dispositionType: "attachment" | "inline",
  requestedName: string
): string {
  const asciiFileName = toAsciiHeaderFileName(requestedName);
  return asciiFileName === requestedName
    ? `${dispositionType}; filename="${asciiFileName}"`
    : `${dispositionType}; filename="${asciiFileName}"; filename*=UTF-8''${encodeURIComponent(requestedName)}`;
}

function inferMimeTypeFromFileName(
  fileName: string,
  currentMime?: string
): string {
  const cleanMime = sanitizeShortText(currentMime, 120)
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (
    cleanMime &&
    cleanMime !== "application/octet-stream" &&
    /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/i.test(cleanMime)
  ) {
    return cleanMime;
  }
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "svg") return "image/svg+xml";
  if (ext === "mp4") return "video/mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "mov") return "video/quicktime";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "wav") return "audio/wav";
  if (ext === "m4a") return "audio/mp4";
  if (ext === "ogg") return "audio/ogg";
  if (ext === "json") return "application/json";
  if (ext === "txt" || ext === "csv") return "text/plain; charset=utf-8";
  if (ext === "zip") return "application/zip";
  return cleanMime && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/i.test(cleanMime)
    ? cleanMime
    : "application/octet-stream";
}

function parseMultipartFormDataBuffer(
  bodyBuffer: Buffer,
  contentTypeHeader: string
): {
  fileBuffer?: Buffer;
  fileName?: string;
  mimeType?: string;
  fields: Record<string, string>;
} {
  const boundaryMatch = contentTypeHeader.match(
    /boundary=(?:"([^"]+)"|([^;\s]+))/i
  );
  if (!boundaryMatch) return { fields: {} };
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  if (!boundary) return { fields: {} };

  const delimiter = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from("\r\n\r\n");

  let fileBuffer: Buffer | undefined;
  let fileName: string | undefined;
  let mimeType: string | undefined;
  const fields: Record<string, string> = {};

  let pos = bodyBuffer.indexOf(delimiter);
  while (pos !== -1) {
    const partStart = pos + delimiter.length;
    // Closing boundary "--"
    if (bodyBuffer[partStart] === 0x2d && bodyBuffer[partStart + 1] === 0x2d) {
      break;
    }

    const headerOffset =
      bodyBuffer[partStart] === 0x0d && bodyBuffer[partStart + 1] === 0x0a
        ? partStart + 2
        : partStart;

    const nextDelimiterPos = bodyBuffer.indexOf(delimiter, headerOffset);
    if (nextDelimiterPos === -1) break;

    const headerEnd = bodyBuffer.indexOf(headerSep, headerOffset);
    if (headerEnd !== -1 && headerEnd < nextDelimiterPos) {
      const headersRaw = bodyBuffer
        .subarray(headerOffset, headerEnd)
        .toString("utf8");
      const contentStart = headerEnd + headerSep.length;
      let contentEnd = nextDelimiterPos;
      if (
        contentEnd >= 2 &&
        bodyBuffer[contentEnd - 2] === 0x0d &&
        bodyBuffer[contentEnd - 1] === 0x0a
      ) {
        contentEnd -= 2;
      }

      const partData = bodyBuffer.subarray(contentStart, contentEnd);
      const nameMatch = headersRaw.match(/name="([^"]+)"/i);
      const dispFilenameMatch = headersRaw.match(/filename="([^"]*)"/i);
      const partContentTypeMatch = headersRaw.match(
        /Content-Type:\s*([^\r\n;]+)/i
      );
      const fieldName = nameMatch ? nameMatch[1] : "";

      if (fieldName === "file" || dispFilenameMatch) {
        fileBuffer = partData;
        if (dispFilenameMatch && dispFilenameMatch[1]) {
          fileName = dispFilenameMatch[1];
        }
        if (partContentTypeMatch && partContentTypeMatch[1]) {
          mimeType = partContentTypeMatch[1].trim();
        }
      } else if (fieldName) {
        fields[fieldName] = partData.toString("utf8").trim();
      }
    }

    pos = nextDelimiterPos;
  }

  return {
    fileBuffer,
    fileName: fields.fileName || fileName,
    mimeType: fields.mimeType || mimeType,
    fields,
  };
}

function streamOctetRequestToFile(
  req: express.Request,
  destPath: string,
  maxBytes: number
): Promise<{ bytes: number } | { errorStatus: number; errorMessage: string }> {
  if (
    req.body &&
    (Buffer.isBuffer(req.body) || req.body instanceof Uint8Array) &&
    req.body.length > 0
  ) {
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body);
    if (buf.length > maxBytes) {
      return Promise.resolve({
        errorStatus: 413,
        errorMessage: `File exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit`,
      });
    }
    try {
      fs.writeFileSync(destPath, buf);
      return Promise.resolve({ bytes: buf.length });
    } catch {
      safeUnlinkFile(destPath);
      return Promise.resolve({
        errorStatus: 500,
        errorMessage: "Failed to persist media file",
      });
    }
  }

  return new Promise((resolve) => {
    let bytes = 0;
    let settled = false;
    const writeStream = fs.createWriteStream(destPath);

    const finish = (
      result: { bytes: number } | { errorStatus: number; errorMessage: string }
    ) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const abortUpload = (errorStatus: number, errorMessage: string) => {
      writeStream.destroy();
      safeUnlinkFile(destPath);
      finish({ errorStatus, errorMessage });
    };

    req.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        req.destroy();
        abortUpload(
          413,
          `File exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit`
        );
      }
    });

    req.on("aborted", () => {
      abortUpload(400, "Upload aborted by client");
    });

    req.on("error", () => {
      abortUpload(400, "Upload stream interrupted");
    });

    writeStream.on("error", () => {
      safeUnlinkFile(destPath);
      finish({ errorStatus: 500, errorMessage: "Failed to persist media file" });
    });

    writeStream.on("finish", () => {
      if (settled) return;
      if (bytes === 0) {
        safeUnlinkFile(destPath);
        finish({ errorStatus: 400, errorMessage: "Missing or empty binary file" });
      } else {
        finish({ bytes });
      }
    });

    req.pipe(writeStream);
  });
}

// Raw binary upload endpoint for chat media/documents (streams zero-RAM for octet-stream, supports multipart fallback)
app.post(
  "/api/chat-media/binary",
  async (req, res, next) => {
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (!contentType.includes("application/octet-stream")) {
      return next();
    }

    const cleanMediaId =
      typeof req.query.mediaId === "string" ? req.query.mediaId.trim() : "";
    const cleanChatId =
      typeof req.query.chatId === "string" ? req.query.chatId.trim() : "";
    if (
      !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanMediaId) ||
      !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanChatId)
    ) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid mediaId or chatId" });
    }
    if (!isAuthorizedChatId(cleanChatId)) {
      return res.status(403).json({
        success: false,
        error: "Direct Chat media upload restricted to authorized member only",
      });
    }

    const rawMediaType =
      typeof req.query.mediaType === "string" ? req.query.mediaType : "";
    if (rawMediaType === "video" || rawMediaType === "audio") {
      return res.status(400).json({
        success: false,
        error: "Only images and documents are allowed in Direct Chat",
      });
    }
    const validType: "image" | "file" =
      rawMediaType === "image" ? "image" : "file";
    const fileName = sanitizeDownloadFileName(
      typeof req.query.fileName === "string" ? req.query.fileName : "attachment"
    );
    const rawMime =
      typeof req.query.mimeType === "string"
        ? req.query.mimeType
        : "application/octet-stream";
    const mimeType = inferMimeTypeFromFileName(fileName, rawMime);

    if (
      chatMediaBinaryMap.size >= 250 &&
      !chatMediaBinaryMap.has(cleanMediaId)
    ) {
      const oldestKey = chatMediaBinaryMap.keys().next().value;
      if (oldestKey) {
        const oldest = chatMediaBinaryMap.get(oldestKey);
        safeUnlinkFile(oldest?.filePath);
        chatMediaBinaryMap.delete(oldestKey);
      }
    }

    const filePath = path.join(CHAT_MEDIA_BINARY_DIR, `${cleanMediaId}.bin`);
    const result = await streamOctetRequestToFile(req, filePath, 8 * 1024 * 1024);
    if ("errorStatus" in result) {
      return res
        .status(result.errorStatus)
        .json({ success: false, error: result.errorMessage });
    }

    const createdAtTs = Number(req.query.createdAt || Date.now());
    const meta: BinaryMediaMeta = {
      mediaId: cleanMediaId,
      chatId: cleanChatId,
      mediaType: validType,
      mimeType,
      fileName,
      fileSize: result.bytes,
      filePath,
      createdAt:
        Number.isFinite(createdAtTs) && createdAtTs > 0
          ? createdAtTs
          : Date.now(),
    };
    chatMediaBinaryMap.set(cleanMediaId, meta);
    saveBinaryMediaIndex();

    return res.json({
      success: true,
      mediaId: cleanMediaId,
      downloadUrl: `/api/chat-media/file/${encodeURIComponent(cleanMediaId)}/${encodeURIComponent(fileName)}`,
    });
  },
  express.raw({
    type: (req) =>
      String(req.headers["content-type"] || "")
        .toLowerCase()
        .includes("multipart/form-data"),
    limit: "12mb",
  }),
  (req, res) => {
    let fileBuffer: Buffer | undefined;
    let rawMediaId = "";
    let rawChatId = "";
    let rawMediaType = "";
    let rawFileName = "attachment";
    let rawMimeType = "application/octet-stream";
    let rawCreatedAt = Date.now();

    if (Buffer.isBuffer(req.body)) {
      const parsed = parseMultipartFormDataBuffer(
        req.body,
        String(req.headers["content-type"] || "")
      );
      fileBuffer = parsed.fileBuffer;
      rawMediaId = parsed.fields.mediaId || "";
      rawChatId = parsed.fields.chatId || "";
      rawMediaType = parsed.fields.mediaType || "";
      rawFileName = parsed.fields.fileName || parsed.fileName || "attachment";
      rawMimeType = parsed.fields.mimeType || parsed.mimeType || "application/octet-stream";
      if (parsed.fields.createdAt) {
        const ts = Number(parsed.fields.createdAt);
        if (Number.isFinite(ts) && ts > 0) rawCreatedAt = ts;
      }
    }

    const cleanMediaId = rawMediaId.trim();
    const cleanChatId = rawChatId.trim();
    if (
      !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanMediaId) ||
      !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanChatId)
    ) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid mediaId or chatId" });
    }
    if (!isAuthorizedChatId(cleanChatId)) {
      return res.status(403).json({
        success: false,
        error: "Direct Chat media upload restricted to authorized member only",
      });
    }
    if (rawMediaType === "video" || rawMediaType === "audio") {
      return res.status(400).json({
        success: false,
        error: "Only images and documents are allowed in Direct Chat",
      });
    }
    if (!fileBuffer || fileBuffer.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: "Missing or empty binary file" });
    }
    if (fileBuffer.length > 8 * 1024 * 1024) {
      return res
        .status(413)
        .json({ success: false, error: "File exceeds 8MB limit" });
    }

    const validType: "image" | "file" =
      rawMediaType === "image" ? "image" : "file";
    const fileName = sanitizeDownloadFileName(rawFileName);
    const mimeType = inferMimeTypeFromFileName(fileName, rawMimeType);

    if (
      chatMediaBinaryMap.size >= 120 &&
      !chatMediaBinaryMap.has(cleanMediaId)
    ) {
      const oldestKey = chatMediaBinaryMap.keys().next().value;
      if (oldestKey) {
        const oldest = chatMediaBinaryMap.get(oldestKey);
        safeUnlinkFile(oldest?.filePath);
        chatMediaBinaryMap.delete(oldestKey);
      }
    }

    const filePath = path.join(CHAT_MEDIA_BINARY_DIR, `${cleanMediaId}.bin`);
    try {
      fs.writeFileSync(filePath, fileBuffer);
    } catch {
      return res
        .status(500)
        .json({ success: false, error: "Failed to persist media file" });
    }

    const meta: BinaryMediaMeta = {
      mediaId: cleanMediaId,
      chatId: cleanChatId,
      mediaType: validType,
      mimeType,
      fileName,
      fileSize: fileBuffer.length,
      filePath,
      createdAt: rawCreatedAt,
    };
    chatMediaBinaryMap.set(cleanMediaId, meta);
    saveBinaryMediaIndex();

    return res.json({
      success: true,
      mediaId: cleanMediaId,
      downloadUrl: `/api/chat-media/file/${encodeURIComponent(cleanMediaId)}/${encodeURIComponent(fileName)}`,
    });
  }
);

function serveChatMediaBinaryFile(
  req: express.Request,
  res: express.Response,
  rawMediaId: string,
  rawRequestedName?: string
) {
  const cleanId = rawMediaId.trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid mediaId" });
  }

  const binaryMeta = chatMediaBinaryMap.get(cleanId);
  if (binaryMeta && fs.existsSync(binaryMeta.filePath)) {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(binaryMeta.filePath);
    } catch {
      return res.status(404).json({ error: "Media file not found" });
    }

    const totalSize = stat.size;
    const finalName =
      rawRequestedName && rawRequestedName.trim()
        ? sanitizeDownloadFileName(rawRequestedName)
        : sanitizeDownloadFileName(binaryMeta.fileName);
    const mimeType = inferMimeTypeFromFileName(finalName, binaryMeta.mimeType);
    const isDownload =
      req.query.download === "1" || req.query.download === "true";

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("X-Chat-Media-Ready", "1");
    if (isDownload) {
      res.setHeader(
        "Content-Disposition",
        buildContentDispositionValue("attachment", finalName)
      );
    } else {
      res.setHeader(
        "Content-Disposition",
        buildContentDispositionValue("inline", finalName)
      );
    }

    const rangeHeader = req.headers.range;
    if (rangeHeader && typeof rangeHeader === "string" && req.method !== "HEAD") {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/i);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(parseInt(match[2], 10), totalSize - 1)
          : totalSize - 1;
        if (
          Number.isFinite(start) &&
          Number.isFinite(end) &&
          start >= 0 &&
          start <= end &&
          end < totalSize
        ) {
          res.status(206);
          res.setHeader(
            "Content-Range",
            `bytes ${start}-${end}/${totalSize}`
          );
          res.setHeader("Content-Length", String(end - start + 1));
          const stream = fs.createReadStream(binaryMeta.filePath, {
            start,
            end,
          });
          stream.on("error", () => {
            if (!res.headersSent) res.status(500).end();
            else res.end();
          });
          return stream.pipe(res);
        }
      }
    }

    res.status(200);
    res.setHeader("Content-Length", String(totalSize));
    if (req.method === "HEAD") {
      return res.end();
    }
    const stream = fs.createReadStream(binaryMeta.filePath);
    stream.on("error", () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    return stream.pipe(res);
  }

  // Fallback for legacy JSON-uploaded media items in chatMediaRelayMap
  const legacyItem = chatMediaRelayMap.get(cleanId);
  if (legacyItem && legacyItem.dataUrl) {
    const commaIdx = legacyItem.dataUrl.indexOf(",");
    if (commaIdx !== -1) {
      const header = legacyItem.dataUrl.slice(0, commaIdx);
      const payload = legacyItem.dataUrl.slice(commaIdx + 1);
      const buf = /;base64/i.test(header)
        ? Buffer.from(payload, "base64")
        : Buffer.from(decodeURIComponent(payload), "utf8");
      const finalName =
        rawRequestedName && rawRequestedName.trim()
          ? sanitizeDownloadFileName(rawRequestedName)
          : sanitizeDownloadFileName(legacyItem.fileName);
      const mimeType = inferMimeTypeFromFileName(finalName, legacyItem.mimeType);
      const isDownload =
        req.query.download === "1" || req.query.download === "true";

      res.status(200);
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("X-Chat-Media-Ready", "1");
      res.setHeader(
        "Content-Disposition",
        buildContentDispositionValue(
          isDownload ? "attachment" : "inline",
          finalName
        )
      );
      if (req.method === "HEAD") {
        return res.end();
      }
      return res.send(buf);
    }
  }

  return res.status(404).json({ error: "Media file not found" });
}

app.head("/api/chat-media/file/:mediaId/:fileName", (req, res) => {
  return serveChatMediaBinaryFile(
    req,
    res,
    String(req.params.mediaId || ""),
    typeof req.params.fileName === "string" ? req.params.fileName : undefined
  );
});

app.get("/api/chat-media/file/:mediaId/:fileName", (req, res) => {
  return serveChatMediaBinaryFile(
    req,
    res,
    String(req.params.mediaId || ""),
    typeof req.params.fileName === "string" ? req.params.fileName : undefined
  );
});

app.head("/api/chat-media/file/:mediaId", (req, res) => {
  return serveChatMediaBinaryFile(req, res, String(req.params.mediaId || ""));
});

app.get("/api/chat-media/file/:mediaId", (req, res) => {
  return serveChatMediaBinaryFile(req, res, String(req.params.mediaId || ""));
});

app.post("/api/chat-media", (req, res) => {
  const {
    mediaId,
    chatId,
    mediaType,
    mimeType,
    fileName,
    fileSize,
    dataUrl,
    createdAt,
  } = req.body || {};
  const cleanMediaId = typeof mediaId === "string" ? mediaId.trim() : "";
  const cleanChatId = typeof chatId === "string" ? chatId.trim() : "";
  if (
    !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanMediaId) ||
    !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanChatId)
  ) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid mediaId or chatId" });
  }
  if (!isAuthorizedChatId(cleanChatId)) {
    return res.status(403).json({
      success: false,
      error: "Direct Chat media upload restricted to authorized member only",
    });
  }
  if (mediaType === "video" || mediaType === "audio") {
    return res.status(400).json({
      success: false,
      error: "Only images and documents are allowed in Direct Chat",
    });
  }
  if (
    typeof dataUrl !== "string" ||
    !dataUrl.startsWith("data:") ||
    dataUrl.length > 12_000_000
  ) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid media payload or exceeds 8MB limit" });
  }

  const validType: "image" | "file" =
    mediaType === "image" ? "image" : "file";

  // Cap relay memory at 30 recent small media items
  if (chatMediaRelayMap.size >= 30 && !chatMediaRelayMap.has(cleanMediaId)) {
    const oldestKey = chatMediaRelayMap.keys().next().value;
    if (oldestKey) chatMediaRelayMap.delete(oldestKey);
  }

  chatMediaRelayMap.set(cleanMediaId, {
    mediaId: cleanMediaId,
    chatId: cleanChatId,
    mediaType: validType,
    mimeType: sanitizeShortText(mimeType, 100) || "application/octet-stream",
    fileName: sanitizeShortText(fileName, 160) || "attachment",
    fileSize: clampSafeInt(fileSize, 8_388_608) || 0,
    dataUrl,
    createdAt:
      typeof createdAt === "number" && createdAt > 0 ? createdAt : Date.now(),
  });
  savePersistedChatMedia();

  return res.json({ success: true, mediaId: cleanMediaId });
});

app.get("/api/chat-media/:mediaId", (req, res) => {
  const rawId =
    typeof req.params.mediaId === "string" ? req.params.mediaId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(rawId)) {
    return res.status(400).json({ success: false, error: "Invalid mediaId" });
  }
  const binaryMeta = chatMediaBinaryMap.get(rawId);
  if (binaryMeta && fs.existsSync(binaryMeta.filePath)) {
    return res.json({
      success: true,
      found: true,
      media: {
        mediaId: binaryMeta.mediaId,
        chatId: binaryMeta.chatId,
        mediaType: binaryMeta.mediaType,
        mimeType: binaryMeta.mimeType,
        fileName: binaryMeta.fileName,
        fileSize: binaryMeta.fileSize,
        createdAt: binaryMeta.createdAt,
        binaryUrl: `/api/chat-media/file/${encodeURIComponent(binaryMeta.mediaId)}/${encodeURIComponent(binaryMeta.fileName)}`,
      },
    });
  }
  const item = chatMediaRelayMap.get(rawId);
  if (!item) {
    return res.status(404).json({ success: true, found: false });
  }
  return res.json({ success: true, found: true, media: item });
});

app.delete("/api/chat-media/by-chat/:chatId", (req, res) => {
  const rawChatId =
    typeof req.params.chatId === "string" ? req.params.chatId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(rawChatId)) {
    return res.status(400).json({ success: false, error: "Invalid chatId" });
  }
  if (!isAuthorizedChatId(rawChatId)) {
    return res.status(403).json({
      success: false,
      error: "Direct Chat is restricted to authorized member only",
    });
  }
  for (const [k, v] of chatMediaRelayMap.entries()) {
    if (v.chatId === rawChatId) {
      chatMediaRelayMap.delete(k);
    }
  }
  for (const [k, v] of chatMediaBinaryMap.entries()) {
    if (v.chatId === rawChatId) {
      safeUnlinkFile(v.filePath);
      chatMediaBinaryMap.delete(k);
    }
  }
  savePersistedChatMedia();
  saveBinaryMediaIndex();
  return res.json({ success: true });
});

// =========================================================================
// Temporary Download Relay (/api/download-relay) for Android WebView DownloadManager
// =========================================================================
interface DownloadRelayEntry {
  buffer?: Buffer;
  filePath?: string;
  byteLength: number;
  mimeType: string;
  fileName: string;
  createdAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __downloadRelayCache: Map<string, DownloadRelayEntry> | undefined;
}

const DOWNLOAD_RELAY_TTL_MS = 2 * 60 * 1000; // 2 minutes
const DOWNLOAD_RELAY_MEMORY_THRESHOLD = 1.5 * 1024 * 1024; // Files > 1.5MB spill directly to /tmp disk

const downloadRelayCache: Map<string, DownloadRelayEntry> =
  globalThis.__downloadRelayCache ??
  (globalThis.__downloadRelayCache = new Map<string, DownloadRelayEntry>());

function cleanupDownloadRelayCache(): void {
  const now = Date.now();
  for (const [key, entry] of downloadRelayCache.entries()) {
    if (!entry || now - entry.createdAt > DOWNLOAD_RELAY_TTL_MS) {
      safeUnlinkFile(entry?.filePath);
      downloadRelayCache.delete(key);
    }
  }
}

setInterval(cleanupDownloadRelayCache, 60_000).unref?.();

app.post(
  "/api/download-relay",
  async (req, res, next) => {
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (!contentType.includes("application/octet-stream")) {
      return next();
    }

    cleanupDownloadRelayCache();

    const fileName = sanitizeDownloadFileName(
      typeof req.query.name === "string" && req.query.name.trim()
        ? req.query.name
        : "download"
    );
    const rawMimeType =
      typeof req.query.mime === "string" && req.query.mime.trim()
        ? req.query.mime
        : "application/octet-stream";
    const mimeType = inferMimeTypeFromFileName(fileName, rawMimeType);
    const id = crypto.randomBytes(8).toString("hex");
    const diskPath = path.join(DOWNLOAD_RELAY_BINARY_DIR, `${id}.bin`);

    const result = await streamOctetRequestToFile(req, diskPath, 32 * 1024 * 1024);
    if ("errorStatus" in result) {
      return res.status(result.errorStatus).json({ error: result.errorMessage });
    }

    downloadRelayCache.set(id, {
      filePath: diskPath,
      byteLength: result.bytes,
      mimeType,
      fileName,
      createdAt: Date.now(),
    });

    return res.json({
      id,
      url: `/api/download-relay?id=${id}&name=${encodeURIComponent(fileName)}`,
    });
  },
  express.raw({
    type: (req) =>
      String(req.headers["content-type"] || "")
        .toLowerCase()
        .includes("multipart/form-data"),
    limit: "35mb",
  }),
  (req, res) => {
    cleanupDownloadRelayCache();

    let fileBuffer: Buffer | null = null;
    let fileName = "download";
    let rawMimeType = "application/octet-stream";

    const contentType = String(req.headers["content-type"] || "").toLowerCase();

    if (
      contentType.includes("multipart/form-data") &&
      Buffer.isBuffer(req.body)
    ) {
      const parsed = parseMultipartFormDataBuffer(
        req.body,
        String(req.headers["content-type"] || "")
      );
      if (parsed.fileBuffer && parsed.fileBuffer.length > 0) {
        fileBuffer = parsed.fileBuffer;
      }
      const chosenName = parsed.fields.fileName || parsed.fileName;
      if (chosenName) {
        fileName = sanitizeDownloadFileName(chosenName);
      }
      const chosenMime = parsed.fields.mimeType || parsed.mimeType;
      if (chosenMime) {
        rawMimeType = chosenMime;
      }
    } else if (req.body && typeof req.body === "object") {
      const bodyObj = req.body as {
        base64?: string;
        fileName?: string;
        mimeType?: string;
      };
      if (
        typeof bodyObj.base64 === "string" &&
        bodyObj.base64.trim().length > 0
      ) {
        let rawBase64 = bodyObj.base64.trim();
        const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.*)$/is);
        if (dataUrlMatch) {
          if (!bodyObj.mimeType && dataUrlMatch[1]) {
            rawMimeType = dataUrlMatch[1];
          }
          rawBase64 = dataUrlMatch[2];
        }
        try {
          const decoded = Buffer.from(rawBase64, "base64");
          if (decoded.length > 0) {
            fileBuffer = decoded;
          }
        } catch {
          fileBuffer = null;
        }
      }
      if (bodyObj.fileName) {
        fileName = sanitizeDownloadFileName(bodyObj.fileName);
      }
      if (bodyObj.mimeType) {
        rawMimeType = bodyObj.mimeType;
      }
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      return res.status(400).json({ error: "Missing or empty file payload" });
    }
    if (fileBuffer.length > 32 * 1024 * 1024) {
      return res.status(413).json({ error: "File exceeds 32MB relay limit" });
    }

    const mimeType = inferMimeTypeFromFileName(fileName, rawMimeType);
    const id = crypto.randomBytes(8).toString("hex");
    const byteLength = fileBuffer.length;

    if (byteLength > DOWNLOAD_RELAY_MEMORY_THRESHOLD) {
      const diskPath = path.join(DOWNLOAD_RELAY_BINARY_DIR, `${id}.bin`);
      try {
        fs.writeFileSync(diskPath, fileBuffer);
        downloadRelayCache.set(id, {
          filePath: diskPath,
          byteLength,
          mimeType,
          fileName,
          createdAt: Date.now(),
        });
      } catch {
        downloadRelayCache.set(id, {
          buffer: fileBuffer,
          byteLength,
          mimeType,
          fileName,
          createdAt: Date.now(),
        });
      }
    } else {
      downloadRelayCache.set(id, {
        buffer: fileBuffer,
        byteLength,
        mimeType,
        fileName,
        createdAt: Date.now(),
      });
    }

    return res.json({
      id,
      url: `/api/download-relay?id=${id}&name=${encodeURIComponent(fileName)}`,
    });
  }
);

function serveDownloadRelayResponse(
  req: express.Request,
  res: express.Response,
  rawId: string,
  rawRequestedName?: string
) {
  cleanupDownloadRelayCache();

  const id = rawId.trim();
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    return res.status(400).json({ error: "Invalid download relay id" });
  }

  const entry = downloadRelayCache.get(id);
  if (!entry) {
    return res.status(404).json({ error: "Download link expired or not found" });
  }

  const requestedName =
    rawRequestedName && rawRequestedName.trim()
      ? sanitizeDownloadFileName(rawRequestedName)
      : sanitizeDownloadFileName(entry.fileName);

  res.status(200);
  res.setHeader(
    "Content-Type",
    inferMimeTypeFromFileName(requestedName, entry.mimeType)
  );
  res.setHeader(
    "Content-Disposition",
    buildContentDispositionValue("attachment", requestedName)
  );
  res.setHeader("Content-Length", String(entry.byteLength));
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "HEAD") {
    return res.end();
  }

  if (entry.filePath && fs.existsSync(entry.filePath)) {
    const stream = fs.createReadStream(entry.filePath);
    stream.on("error", () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    return stream.pipe(res);
  }

  if (entry.buffer) {
    return res.send(entry.buffer);
  }

  return res.status(404).json({ error: "Download payload unavailable" });
}

app.head("/api/download-relay/:id/:fileName", (req, res) => {
  const id = typeof req.params.id === "string" ? req.params.id : "";
  const fileNameParam =
    typeof req.params.fileName === "string" ? req.params.fileName : undefined;
  return serveDownloadRelayResponse(req, res, id, fileNameParam);
});

app.get("/api/download-relay/:id/:fileName", (req, res) => {
  const id = typeof req.params.id === "string" ? req.params.id : "";
  const fileNameParam =
    typeof req.params.fileName === "string" ? req.params.fileName : undefined;
  return serveDownloadRelayResponse(req, res, id, fileNameParam);
});

app.head("/api/download-relay", (req, res) => {
  const id = typeof req.query.id === "string" ? req.query.id : "";
  const nameQuery =
    typeof req.query.name === "string" ? req.query.name : undefined;
  return serveDownloadRelayResponse(req, res, id, nameQuery);
});

app.get("/api/download-relay", (req, res) => {
  const id = typeof req.query.id === "string" ? req.query.id : "";
  const nameQuery =
    typeof req.query.name === "string" ? req.query.name : undefined;
  return serveDownloadRelayResponse(req, res, id, nameQuery);
});

// =========================================================================
// Hardened Authentication Endpoints
// =========================================================================
app.post("/api/auth/login", (req, res) => {
  const lockRem = checkIpLock(req);
  if (lockRem > 0) {
    return res.status(429).json({
      success: false,
      error: `Too many failed attempts. Try again in ${Math.ceil(lockRem / 1000)}s.`,
      retryAfterSec: Math.ceil(lockRem / 1000),
    });
  }

  const { userId, password } = req.body || {};
  const store = readStore();

  if (verifyOwnerPasswordAgainstStore(store, userId, password)) {
    clearIpFailures(req);
    const expectedId = (store.ownerConfig?.ownerId || DEFAULT_OWNER_ID)
      .trim()
      .toLowerCase();
    const { token, expiresAt } = signSessionToken({
      role: "owner",
      userId: expectedId,
      scope: "admin",
    });
    return res.json({
      success: true,
      role: "owner",
      userId: expectedId,
      displayName: store.ownerConfig?.name || "Owner",
      token,
      expiresAt,
    });
  }

  const member = verifyTeamMemberAgainstStore(store, userId, password);
  if (member) {
    clearIpFailures(req);
    const { token, expiresAt } = signSessionToken({
      role: "team",
      userId: member.userId,
      scope: "admin",
    });
    return res.json({
      success: true,
      role: "team",
      userId: member.userId,
      displayName: member.name || member.userId,
      token,
      expiresAt,
    });
  }

  recordIpFailure(req);
  return res.status(401).json({
    success: false,
    error: "Invalid Username or 4+ digit Password.",
  });
});

app.post("/api/auth/super-profile", (req, res) => {
  const lockRem = checkIpLock(req);
  if (lockRem > 0) {
    return res.status(429).json({
      success: false,
      error: `Too many failed attempts. Try again in ${Math.ceil(lockRem / 1000)}s.`,
      retryAfterSec: Math.ceil(lockRem / 1000),
    });
  }

  const { username, password } = req.body || {};
  const store = readStore();

  if (verifyOwnerPasswordAgainstStore(store, username, password)) {
    clearIpFailures(req);
    const expectedId = (store.ownerConfig?.ownerId || DEFAULT_OWNER_ID)
      .trim()
      .toLowerCase();
    const { token, expiresAt } = signSessionToken({
      role: "owner",
      userId: expectedId,
      scope: "super_profile",
    });
    return res.json({
      success: true,
      username: expectedId,
      token,
      expiresAt,
    });
  }

  recordIpFailure(req);
  return res.status(401).json({
    success: false,
    error: "Incorrect Owner Username or 4+ digit Password.",
  });
});

// =========================================================================
// Protected Admin Endpoints (Bearer Token Required)
// =========================================================================
app.post("/api/admin/owner", (req, res) => {
  const store = readStore();
  const auth = authorizeRequest(req, store, true);
  if (!auth.ok) {
    return res
      .status(401)
      .json({ error: "Unauthorized: Owner session required" });
  }

  const incomingCfg = req.body?.ownerConfig || {};
  const nextOwnerConfig = sanitizeOwnerConfigForPublic({
    ...store.ownerConfig,
    ...incomingCfg,
  });

  store.ownerConfig = nextOwnerConfig;
  store.updatedAt = req.body?.updatedAt || Date.now();

  if (writeStore(store)) {
    return res.json({
      success: true,
      ownerConfig: store.ownerConfig,
      updatedAt: store.updatedAt,
    });
  }
  return res.status(500).json({ error: "Failed to save configuration" });
});

app.post("/api/admin/modules", (req, res) => {
  const store = readStore();
  const auth = authorizeRequest(req, store, false);
  if (!auth.ok) {
    return res.status(401).json({ error: "Unauthorized: Invalid credentials" });
  }

  if (!Array.isArray(req.body?.modules) || req.body.modules.length > 50) {
    return res.status(400).json({ error: "Invalid modules payload" });
  }

  store.modules = req.body.modules;
  store.updatedAt = req.body?.updatedAt || Date.now();

  if (writeStore(store)) {
    return res.json({
      success: true,
      modules: store.modules,
      updatedAt: store.updatedAt,
    });
  }
  return res.status(500).json({ error: "Failed to save modules" });
});

app.post("/api/admin/reset", (req, res) => {
  const store = readStore();
  const auth = authorizeRequest(req, store, true);
  if (!auth.ok) {
    return res
      .status(401)
      .json({ error: "Unauthorized: Owner session required" });
  }

  const resetData = {
    ownerConfig: sanitizeOwnerConfigForPublic(DEFAULT_OWNER),
    modules: INITIAL_MODULES,
    chatUsers: store.chatUsers || [],
    updatedAt: req.body?.updatedAt || Date.now(),
  };

  if (writeStore(resetData)) {
    return res.json({
      success: true,
      ownerConfig: resetData.ownerConfig,
      modules: resetData.modules,
      updatedAt: resetData.updatedAt,
    });
  }
  return res.status(500).json({ error: "Failed to reset configuration" });
});

app.post("/api/admin/publish", (req, res) => {
  const store = readStore();
  const auth = authorizeRequest(req, store, false);
  if (!auth.ok) {
    return res.status(401).json({ error: "Unauthorized: Invalid credentials" });
  }

  try {
    const cleanOwner = sanitizeOwnerConfigForPublic(store.ownerConfig);
    const dataTsPath = path.join(process.cwd(), "src", "data.ts");
    const dataTsContent = `import { AppModule, OwnerConfig, UserConfig } from './types';

export const INITIAL_MODULES: AppModule[] = ${JSON.stringify(
      store.modules,
      null,
      2
    )};

export const DEFAULT_OWNER: OwnerConfig = ${JSON.stringify(
      cleanOwner,
      null,
      2
    )};

export const DEFAULT_USER: UserConfig = {
  name: '',
  avatarUrl: '',
  isFirstTime: true,
};
`;

    if (fs.existsSync(path.join(process.cwd(), "src"))) {
      res.json({ success: true, message: "Published successfully to public!" });
      setTimeout(() => {
        try {
          fs.writeFileSync(dataTsPath, dataTsContent, "utf-8");
        } catch (e) {
          console.error("Delayed write failed:", e);
        }
      }, 2000);
      return;
    } else {
      return res
        .status(400)
        .json({ error: "Publishing is only available in development environment." });
    }
  } catch (err) {
    console.error("Error publishing to data.ts:", err);
    return res
      .status(500)
      .json({ error: "Failed to publish changes to source." });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
