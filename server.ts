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
// Salted SHA-256 hex digest for username "owner" + 8-digit Owner Password
const DEFAULT_OWNER_PASSWORD_HASH =
  "31dec9bebe328a6d72977033bd8d00a85d85c8d53e29018357b0a073f7d4a1ba";

// Ephemeral HMAC key if SESSION_SECRET is not provided in environment
const SESSION_HMAC_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Hide Express header & attach baseline HTTP hardening headers
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.setHeader("X-XSS-Protection", "1; mode=block");
  next();
});

// Enable JSON body limit for gallery image uploads
app.use(express.json({ limit: "20mb" }));

const STORE_PATH = process.env.VERCEL
  ? path.join("/tmp", "store.json")
  : path.join(process.cwd(), "store.json");

const INITIAL_STORE = {
  ownerConfig: DEFAULT_OWNER,
  modules: INITIAL_MODULES,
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
  };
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
// Store Helpers
// =========================================================================
function readStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      return {
        ...parsed,
        ownerConfig: sanitizeOwnerConfigForPublic(parsed.ownerConfig),
      };
    }
  } catch (err) {
    console.error("Error reading store.json:", err);
  }
  return {
    ...INITIAL_STORE,
    ownerConfig: sanitizeOwnerConfigForPublic(INITIAL_STORE.ownerConfig),
  };
}

function writeStore(data: any) {
  try {
    const cleanData = {
      ...data,
      ownerConfig: sanitizeOwnerConfigForPublic(data.ownerConfig),
      updatedAt: data.updatedAt || Date.now(),
    };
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
  const store = readStore();
  res.json({
    ownerConfig: sanitizeOwnerConfigForPublic(store.ownerConfig),
    modules: store.modules || [],
    updatedAt: store.updatedAt || 0,
  });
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
    error: "Invalid Username or 8-digit Password.",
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
    error: "Incorrect Owner Username or 8-digit Password.",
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
    updatedAt: req.body?.updatedAt || Date.now(),
  };

  if (writeStore(resetData)) {
    return res.json({ success: true, ...resetData });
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
