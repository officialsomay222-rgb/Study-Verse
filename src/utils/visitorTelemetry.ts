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
        visitCount: typeof parsed.visitCount === 'number' && parsed.visitCount > 0 ? parsed.visitCount : 0,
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

export function collectDeviceSnapshot(): {
  deviceLabel: string;
  timezone: string;
  screenSize: string;
} {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return { deviceLabel: 'Unknown', timezone: 'UTC', screenSize: '' };
  }

  const ua = navigator.userAgent || '';
  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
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
  const hasSetName = Boolean(cleanName && !user.isFirstTime);
  const effectiveName = cleanName || `Visitor ${uid.slice(-4)}`;
  const actionText =
    lastActionLabel ||
    (event === 'enter' ? 'Entered Site' : event === 'leave' ? 'Left Site' : 'Browsing');

  const serverPayload = {
    userId: uid,
    name: effectiveName,
    avatarUrl: user.avatarUrl || '',
    hasSetName,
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
    fallbackName: effectiveName,
    avatarUrl: user.avatarUrl || '',
    hasSetName,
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
