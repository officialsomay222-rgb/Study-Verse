import { syncVisitorTelemetryToFirestore, getOrCreateDeviceUserId } from '../firebase';
import { UserConfig } from '../types';

const STATS_STORAGE_KEY = 'studyverse_visitor_stats_v1';

interface LocalVisitStats {
  visitCount: number;
  totalTimeSpentSec: number;
}

let activeSegmentStartedAt: number | null = null;
let lastTrackedEventAt = 0;

function readLocalStats(): LocalVisitStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        visitCount:
          typeof parsed.visitCount === 'number' && parsed.visitCount > 0
            ? parsed.visitCount
            : 0,
        totalTimeSpentSec:
          typeof parsed.totalTimeSpentSec === 'number' && parsed.totalTimeSpentSec >= 0
            ? parsed.totalTimeSpentSec
            : 0,
      };
    }
  } catch {
    // ignore
  }
  return { visitCount: 0, totalTimeSpentSec: 0 };
}

function writeLocalStats(stats: LocalVisitStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

/**
 * Detects automated headless browsers, search crawlers, uptime bots, and link-preview fetchers
 * so they never pollute Direct Chat or Visitor Telemetry.
 */
export function isAutomatedVisitor(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return true;
  }

  const nav = navigator as Navigator & { webdriver?: boolean };
  if (nav.webdriver === true) {
    return true;
  }

  const ua = navigator.userAgent || '';
  if (
    /HeadlessChrome|PhantomJS|SlimerJS|Playwright|Puppeteer|Selenium|Googlebot|bingbot|YandexBot|Baiduspider|DuckDuckBot|Slurp|facebookexternalhit|WhatsApp|TelegramBot|Discordbot|Twitterbot|Slackbot|LinkedInBot|curl|wget|python-requests|axios|node-fetch|Lighthouse|Chrome-Lighthouse|PTST|Pingdom|UptimeRobot/i.test(
      ua
    )
  ) {
    return true;
  }

  if (window.innerWidth === 0 || window.innerHeight === 0) {
    return true;
  }

  return false;
}

/**
 * Returns true ONLY after a real visitor has completed the mandatory Name Setup screen.
 */
export function hasCompletedNameGate(user: UserConfig): boolean {
  if (!user || user.isFirstTime) return false;
  const cleanName = (user.name || '').trim();
  if (cleanName.length < 2) return false;
  if (/^(Visitor|Member)\s+[a-zA-Z0-9_-]{3,8}$/i.test(cleanName)) return false;
  return true;
}

export function collectDeviceSnapshot(): {
  deviceLabel: string;
  timezone: string;
  screenSize: string;
} {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return { deviceLabel: 'Unknown', timezone: 'UTC', screenSize: '' };
  }

  const ua = navigator.userAgent || '';
  const uaData = (navigator as any).userAgentData as
    | { platform?: string; mobile?: boolean }
    | undefined;
  const platformHint = (uaData?.platform || '').trim();
  const isTouchDevice =
    (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1) ||
    Boolean(uaData?.mobile) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

  let os = 'Desktop';
  if (/Android/i.test(ua) || platformHint === 'Android') {
    os = 'Android';
  } else if (/iPhone|iPad|iPod/i.test(ua) || platformHint === 'iOS') {
    os = /iPad/i.test(ua) ? 'iPadOS' : 'iOS';
  } else if (/Windows/i.test(ua) || platformHint === 'Windows') {
    os = 'Windows';
  } else if (/CrOS/i.test(ua) || platformHint === 'Chrome OS') {
    os = 'ChromeOS';
  } else if (/Mac OS X|Macintosh/i.test(ua) || platformHint === 'macOS') {
    os = isTouchDevice ? 'iPadOS' : 'macOS';
  } else if (/Linux/i.test(ua) || platformHint === 'Linux') {
    // Android browsers in "Desktop site" mode send "X11; Linux x86_64"
    os = isTouchDevice ? 'Android (Desktop Mode)' : 'Linux';
  }

  let browser = 'Browser';
  if (/;\s*wv\b/i.test(ua) && os.startsWith('Android')) browser = 'App WebView';
  else if (/EdgA?|EdgiOS/i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Browser';
  else if (/Chrome|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Safari/i.test(ua)) browser = 'Safari';

  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timezone = 'UTC';
  }

  const screenSize = `${window.innerWidth}x${window.innerHeight}`;

  return {
    deviceLabel: `${os} · ${browser}`,
    timezone,
    screenSize,
  };
}

function postBeaconTelemetry(payload: Record<string, any>, isLeaving: boolean): void {
  const url = '/api/chat-users/telemetry';
  const body = JSON.stringify(payload);

  if (isLeaving && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(url, blob)) {
        return;
      }
    } catch {
      // fall through to keepalive fetch
    }
  }

  try {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

export function trackVisitorEvent(
  event: 'enter' | 'leave' | 'action',
  user: UserConfig,
  lastActionLabel?: string
): void {
  // Never track automated bots or visitors who have not submitted their name yet
  if (isAutomatedVisitor() || !hasCompletedNameGate(user)) {
    return;
  }

  const now = Date.now();
  const uid = getOrCreateDeviceUserId(user.userId);
  const stats = readLocalStats();
  let sessionDurationSec = 0;

  if (event === 'enter') {
    // Prevent counting rapid duplicate enter events within 15s
    if (activeSegmentStartedAt !== null && now - activeSegmentStartedAt < 15_000) {
      return;
    }
    activeSegmentStartedAt = now;
    stats.visitCount = (stats.visitCount || 0) + 1;
    writeLocalStats(stats);
  } else if (event === 'leave') {
    if (activeSegmentStartedAt !== null) {
      sessionDurationSec = Math.max(1, Math.round((now - activeSegmentStartedAt) / 1000));
      stats.totalTimeSpentSec = (stats.totalTimeSpentSec || 0) + sessionDurationSec;
      activeSegmentStartedAt = null;
      writeLocalStats(stats);
    } else if (now - lastTrackedEventAt < 2_000) {
      return;
    }
  } else {
    if (activeSegmentStartedAt === null) {
      activeSegmentStartedAt = now;
      stats.visitCount = Math.max(1, stats.visitCount || 1);
      writeLocalStats(stats);
    }
  }

  lastTrackedEventAt = now;
  const device = collectDeviceSnapshot();
  const cleanName = (user.name || '').trim();
  const actionText =
    lastActionLabel ||
    (event === 'enter' ? 'Entered Site' : event === 'leave' ? 'Left Site' : 'Browsing');

  const serverPayload = {
    userId: uid,
    name: cleanName,
    avatarUrl: user.avatarUrl || '',
    hasSetName: true,
    event,
    sessionDurationSec,
    totalTimeSpentSec: stats.totalTimeSpentSec,
    visitCount: Math.max(1, stats.visitCount),
    lastAction: actionText,
    deviceLabel: device.deviceLabel,
    timezone: device.timezone,
    screenSize: device.screenSize,
    createdAt: user.createdAt || now,
  };

  postBeaconTelemetry(serverPayload, event === 'leave');

  syncVisitorTelemetryToFirestore({
    userId: uid,
    fallbackName: cleanName,
    avatarUrl: user.avatarUrl || '',
    hasSetName: true,
    isOnline: event !== 'leave',
    lastSeenAt: now,
    ...(event === 'leave' ? { lastLeftAt: now, lastSessionDurationSec: sessionDurationSec } : {}),
    visitCount: Math.max(1, stats.visitCount),
    totalTimeSpentSec: stats.totalTimeSpentSec,
    deviceLabel: device.deviceLabel,
    timezone: device.timezone,
    screenSize: device.screenSize,
    lastAction: actionText,
    createdAt: user.createdAt || now,
  }).catch(() => {});
}
