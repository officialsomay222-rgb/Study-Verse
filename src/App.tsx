import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Home, User as UserIcon, X, ExternalLink, RefreshCw } from 'lucide-react';
import {
  AppModule,
  OwnerConfig,
  UserConfig,
  ThemeId,
  GlassSettings,
  DEFAULT_GLASS_SETTINGS,
  SuperProfileState,
  TeamChatAccessState,
  ChatUserProfile,
} from './types';
import { INITIAL_MODULES, DEFAULT_OWNER, DEFAULT_USER } from './data';
import { THEME_OPTIONS } from './themes';
import { Header } from './components/Header';
import { HomeTab } from './components/HomeTab';
import { OwnerTab } from './components/OwnerTab';
import { ProfileTab } from './components/ProfileTab';
import { AdminPanel, ADMIN_SESSION_STORAGE_KEY } from './components/AdminPanel';
import { NameSetupModal } from './components/NameSetupModal';
import { DirectChatModal } from './components/DirectChatModal';
import { SuperProfileModal } from './components/SuperProfileModal';
import { LiquidCapsuleNavbar } from './components/LiquidCapsuleNavbar';
import { GlassSettingsDrawer } from './components/GlassSettingsDrawer';
import { YouTubeTopBar } from './components/YouTubeTopBar';
import {
  subscribeToGlobalConfig,
  saveGlobalConfigToFirestore,
  getOrCreateDeviceUserId,
  getTeamAdminChatId,
  syncChatUserProfile,
  ensureChatUserSynced,
  CURRENT_PROFILE_SYNC_VERSION,
  hasCompletedFinalSyncEpoch,
  markFinalSyncEpochCompleted,
  isValidRealDisplayName,
  isAuthorizedDirectChatUser,
  subscribeToAllChatUsers,
  subscribeToUserChatStatus,
  testFirestoreConnection,
  fetchChatUsersFromServerApi,
  mergeChatUserLists,
} from './firebase';
import { releaseGpuLayers, activateGpuLayers } from './utils/gpuLayerManager';
import { markLanded, setDoomLoadingActive, purgeHeavyCache } from './utils/dynamicCache';
import {
  trackVisitorEvent,
  hasCompletedNameGate,
  isAutomatedVisitor,
} from './utils/visitorTelemetry';
import {
  normalizeSecureOwnerConfig,
  sanitizeOwnerConfigForPublicSync,
} from './utils/security';
import { apiUrl, apiFetch } from './utils/apiEndpoint';

const getAdminAuthHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.token) {
        headers.Authorization = `Bearer ${parsed.token}`;
      }
    }
  } catch {
    // ignore
  }
  return headers;
};

const normalizeModulesForDirectChat = (list: AppModule[]): AppModule[] =>
  list.map((mod) => {
    if (
      mod.id === 1 &&
      mod.name.trim().toLowerCase().includes('manus ai') &&
      !(mod.url || '').trim()
    ) {
      return {
        ...mod,
        name: 'Direct Chat',
        desc: 'Message Owner directly & get live replies',
        tag: 'CHAT',
        tagBg: 'bg-[#5B63E6]',
        iconName: 'MessageCircle',
        iconBg: 'bg-gradient-to-br from-indigo-500 to-cyan-500 text-white',
        imageUrl: '',
      };
    }
    return mod;
  });

export default function App() {
  // Theme state
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    const savedId = localStorage.getItem('app_theme_id') as ThemeId | null;
    if (savedId && THEME_OPTIONS.some(t => t.id === savedId)) {
      return savedId;
    }
    const savedDark = localStorage.getItem('app_theme');
    if (savedDark !== null) {
      try {
        return JSON.parse(savedDark) ? 'liquid-dark' : 'liquid-light';
      } catch {
        return 'liquid-dark';
      }
    }
    return 'liquid-dark';
  });

  const isDark = themeId !== 'liquid-light';
  const currentTheme = THEME_OPTIONS.find(t => t.id === themeId) || THEME_OPTIONS[0];

  const handleSelectTheme = (id: ThemeId) => {
    setThemeId(id);
    localStorage.setItem('app_theme_id', id);
    localStorage.setItem('app_theme', JSON.stringify(id !== 'liquid-light'));
  };

  const handleCycleTheme = () => {
    const currentIndex = THEME_OPTIONS.findIndex(t => t.id === themeId);
    const nextIndex = (currentIndex + 1) % THEME_OPTIONS.length;
    handleSelectTheme(THEME_OPTIONS[nextIndex].id);
  };

  // Active tab & modal states
  const [activeTab, setActiveTab] = useState<'home' | 'owner' | 'profile'>('home');
  const [activeChatModule, setActiveChatModule] = useState<AppModule | null>(null);
  const [isPageLoading, setIsPageLoading] = useState<boolean>(false);
  const [isDockPressed, setIsDockPressed] = useState<boolean>(false);

  // One-time-per-device Super Profile state & Live Direct Chat directory
  const [superProfile, setSuperProfile] = useState<SuperProfileState | null>(() => {
    try {
      const saved = localStorage.getItem('studyverse_super_profile_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.activated) return parsed;
      }
    } catch (e) {
      console.warn('Error parsing super profile state', e);
    }
    return null;
  });
  const [teamChatAccess, setTeamChatAccess] = useState<TeamChatAccessState | null>(() => {
    try {
      const saved = localStorage.getItem('studyverse_team_chat_access_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.activated && parsed.chatId) return parsed;
      }
    } catch (e) {
      console.warn('Error parsing team chat access state', e);
    }
    return null;
  });
  const [isSuperProfileModalOpen, setIsSuperProfileModalOpen] = useState<boolean>(false);
  const [superProfileModalMode, setSuperProfileModalMode] = useState<'owner' | 'team_chat'>('owner');
  const [firestoreChatUsers, setFirestoreChatUsers] = useState<ChatUserProfile[]>([]);
  const [serverChatUsers, setServerChatUsers] = useState<ChatUserProfile[]>([]);
  const [serverInboxAuthExpired, setServerInboxAuthExpired] = useState<boolean>(false);
  const [myChatStatus, setMyChatStatus] = useState<ChatUserProfile | null>(null);

  const chatUsers = useMemo(
    () => mergeChatUserLists(firestoreChatUsers, serverChatUsers),
    [firestoreChatUsers, serverChatUsers]
  );

  // Glass & 120 FPS Performance state (120 FPS toggle always ON by default for ultra-fast smooth performance)
  const [glassSettings, setGlassSettings] = useState<GlassSettings>(() => {
    const savedV4 = localStorage.getItem('app_glass_settings_v4');
    if (savedV4) {
      try {
        const parsed = JSON.parse(savedV4);
        return {
          ...DEFAULT_GLASS_SETTINGS,
          ...parsed,
          lowEndPerformanceMode: true,
          doomLoadingEnabled: true,
        };
      } catch (e) {
        console.error('Error parsing glass settings v4', e);
      }
    }
    const savedPrev = localStorage.getItem('app_glass_settings_v3') || localStorage.getItem('app_glass_settings_v2');
    if (savedPrev) {
      try {
        const parsedPrev = JSON.parse(savedPrev);
        return {
          ...DEFAULT_GLASS_SETTINGS,
          navBarMode: parsedPrev.navBarMode || 'auto',
          lowEndPerformanceMode: true,
          doomLoadingEnabled: true,
        };
      } catch {
        // ignore
      }
    }
    return {
      ...DEFAULT_GLASS_SETTINGS,
      lowEndPerformanceMode: true,
      doomLoadingEnabled: true,
    };
  });

  const [isGlassDrawerOpen, setIsGlassDrawerOpen] = useState<boolean>(false);

  // Apply glass settings to root CSS variables for dynamic live rendering across all components
  useEffect(() => {
    localStorage.setItem('app_glass_settings_v4', JSON.stringify(glassSettings));
    const root = document.documentElement;
    root.style.setProperty('--glass-blur', `${glassSettings.blur}px`);
    root.style.setProperty('--glass-dock-blur', `${Math.max(glassSettings.blur, 8)}px`);
    root.style.setProperty('--glass-opacity', `${glassSettings.opacity / 100}`);
    root.style.setProperty('--glass-specular', `${glassSettings.specularIntensity / 100}`);
    root.style.setProperty('--glass-glow', `${glassSettings.glowIntensity / 100}`);

    if (glassSettings.lowEndPerformanceMode) {
      root.setAttribute('data-low-perf', 'true');
      setDoomLoadingActive(true);
    } else {
      root.removeAttribute('data-low-perf');
      setDoomLoadingActive(false);
    }
  }, [glassSettings]);

  // One-tap quick toggle between Liquid Glass and Ultra-Lite Phone Mode
  const handleToggleUltraLite = () => {
    const next = !glassSettings.lowEndPerformanceMode;
    setDoomLoadingActive(next);
    if (next) {
      purgeHeavyCache();
    }
    setGlassSettings(prev => ({
      ...prev,
      lowEndPerformanceMode: next,
      doomLoadingEnabled: next,
      blur: next ? 0 : Math.max(prev.blur, 16),
    }));
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(next ? [12, 20] : 10);
    }
  };

  const isChatOpen = Boolean(activeChatModule);

  // Floating 3D Parallax Controller (On-demand desktop mouse only, zero mobile touch/scroll overhead, paused while Chat is open)
  useEffect(() => {
    const root = document.documentElement;
    // Bypass continuous root variable mutations on low-end mode, active chat, or touch-primary mobile devices for 120fps scrolling
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    if (isChatOpen || glassSettings.lowEndPerformanceMode || isCoarsePointer) {
      root.style.setProperty('--tilt-x', '0');
      root.style.setProperty('--tilt-y', '0');
      releaseGpuLayers();
      return;
    }

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId: number | null = null;
    let isMoving = false;
    let idleTimer: NodeJS.Timeout | null = null;

    const updateParallax = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;

      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        currentX = targetX;
        currentY = targetY;
        root.style.setProperty('--tilt-x', currentX.toFixed(3));
        root.style.setProperty('--tilt-y', currentY.toFixed(3));
        rafId = null;
        return;
      }

      currentX += dx * 0.12;
      currentY += dy * 0.12;

      root.style.setProperty('--tilt-x', currentX.toFixed(3));
      root.style.setProperty('--tilt-y', currentY.toFixed(3));

      rafId = requestAnimationFrame(updateParallax);
    };

    const startParallaxLoop = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(updateParallax);
      }
      if (!isMoving) {
        isMoving = true;
        activateGpuLayers();
      }
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        isMoving = false;
        releaseGpuLayers();
      }, 800);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const halfWidth = window.innerWidth / 2;
      const halfHeight = window.innerHeight / 2;
      targetX = Math.max(-1, Math.min(1, (e.clientX - halfWidth) / halfWidth));
      targetY = Math.max(-1, Math.min(1, (e.clientY - halfHeight) / halfHeight));
      startParallaxLoop();
    };

    const handlePointerLeave = () => {
      targetX = 0;
      targetY = 0;
      startParallaxLoop();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mouseleave', handlePointerLeave, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (idleTimer) clearTimeout(idleTimer);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mouseleave', handlePointerLeave);
      releaseGpuLayers();
    };
  }, [glassSettings.lowEndPerformanceMode, isChatOpen]);

  // Pre-mount all tabs in memory so switching to Settings/Owner never shows messy skeleton loaders while scrolling
  const handleTabChange = (newTab: 'home' | 'owner' | 'profile') => {
    if (newTab === activeTab) return;
    markLanded(newTab);
    setIsPageLoading(false);
    setActiveTab(newTab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  // Route / Admin state
  const [isAdminView, setIsAdminView] = useState<boolean>(() => {
    const path = window.location.pathname;
    const hash = window.location.hash;
    return path.endsWith('/admin') || path === '/admin' || hash === '#admin' || hash === '#/admin';
  });

  // User state (always backed by a persistent device userId for private Direct Chat)
  const [user, setUser] = useState<UserConfig>(() => {
    const saved = localStorage.getItem('app_user_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const uid = getOrCreateDeviceUserId(parsed.userId);
        return {
          ...DEFAULT_USER,
          ...parsed,
          userId: uid,
          createdAt: parsed.createdAt || Date.now(),
        };
      } catch (e) {
        console.error('Error parsing user config', e);
      }
    }
    return {
      ...DEFAULT_USER,
      userId: getOrCreateDeviceUserId(),
      createdAt: Date.now(),
    };
  });

  // Owner state (normalized to strip any legacy 4-digit PIN and enforce 8-digit SHA-256 hash)
  const [ownerConfig, setOwnerConfig] = useState<OwnerConfig>(() => {
    const saved = localStorage.getItem('app_owner_config');
    if (saved) {
      try {
        return normalizeSecureOwnerConfig(JSON.parse(saved));
      } catch (e) {
        console.error('Error parsing owner config', e);
      }
    }
    return normalizeSecureOwnerConfig(DEFAULT_OWNER);
  });

  // Loading state for global config
  const [isConfigLoaded, setIsConfigLoaded] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(() => {
    const saved = localStorage.getItem('app_config_timestamp');
    return saved ? parseInt(saved, 10) : 0;
  });
  const lastUpdatedAtRef = useRef<number>(lastUpdatedAt);
  const hasFirestoreSyncedRef = useRef<boolean>(false);

  // Sync ref with state
  useEffect(() => {
    lastUpdatedAtRef.current = lastUpdatedAt;
  }, [lastUpdatedAt]);

  // Modules state
  const [modules, setModules] = useState<AppModule[]>(() => {
    const saved = localStorage.getItem('app_modules');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeModulesForDirectChat(parsed);
        }
      } catch (e) {
        console.error('Error parsing modules', e);
      }
    }
    return normalizeModulesForDirectChat(INITIAL_MODULES);
  });

  // Fetch global config from Firestore on mount for live multi-user sync
  useEffect(() => {
    const unsubscribe = subscribeToGlobalConfig(
      (data) => {
        if (!data) return;
        const incomingTime = data.updatedAt || 0;
        // Accept incoming Firestore data if newer or if this is our initial Firestore hydration
        if (!hasFirestoreSyncedRef.current || incomingTime >= lastUpdatedAtRef.current || lastUpdatedAtRef.current === 0) {
          hasFirestoreSyncedRef.current = true;
          if (data.ownerConfig) {
            const safeOwner = normalizeSecureOwnerConfig(data.ownerConfig);
            setOwnerConfig(safeOwner);
            try {
              localStorage.setItem('app_owner_config', JSON.stringify(safeOwner));
            } catch (e) {
              console.warn('localStorage error', e);
            }
          }
          if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
            const normalized = normalizeModulesForDirectChat(data.modules);
            setModules(normalized);
            try {
              localStorage.setItem('app_modules', JSON.stringify(normalized));
            } catch (e) {
              console.warn('localStorage error', e);
            }
          }
          if (incomingTime > 0) {
            lastUpdatedAtRef.current = incomingTime;
            setLastUpdatedAt(incomingTime);
            try {
              localStorage.setItem('app_config_timestamp', String(incomingTime));
            } catch (e) {
              console.warn('localStorage error', e);
            }
          }
        }
        setIsConfigLoaded(true);
      },
      (err) => {
        console.warn('Could not listen to remote global config:', err);
        setIsConfigLoaded(true);
      }
    );

    return () => unsubscribe();
  }, []);

  // Sync with Backend API to get live configuration on mount & whenever tab regains focus
  useEffect(() => {
    const pullServerConfig = () => {
      apiFetch('/api/config')
        .then((res) => res.json())
        .then((data) => {
          const incomingTime = data.updatedAt || 0;
          // Accept whenever server config is newer than current state
          if (incomingTime > 0 && incomingTime > lastUpdatedAtRef.current) {
            if (data.ownerConfig) {
              const safeOwner = normalizeSecureOwnerConfig(data.ownerConfig);
              setOwnerConfig(safeOwner);
              try {
                localStorage.setItem('app_owner_config', JSON.stringify(safeOwner));
              } catch {}
            }
            if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
              const normalized = normalizeModulesForDirectChat(data.modules);
              setModules(normalized);
              try {
                localStorage.setItem('app_modules', JSON.stringify(normalized));
              } catch {}
            }
            lastUpdatedAtRef.current = incomingTime;
            setLastUpdatedAt(incomingTime);
            try {
              localStorage.setItem('app_config_timestamp', String(incomingTime));
            } catch {}
          }
          setIsConfigLoaded(true);
        })
        .catch((err) => {
          console.warn('Failed to fetch live config from server:', err);
          setIsConfigLoaded(true);
        });
    };

    pullServerConfig();
    const handleFocus = () => pullServerConfig();
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);

  // Validate Firestore connection on startup & push member profile on first login, boot, update push, or reconnect
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  const latestUserRef = useRef<UserConfig>(user);
  const lastProfileSyncAtRef = useRef<number>(0);
  const lastSyncedKeyRef = useRef<string>('');

  useEffect(() => {
    latestUserRef.current = user;
  }, [user]);

  const pushMemberProfile = (target: UserConfig, force = false) => {
    if (isAutomatedVisitor() || !hasCompletedNameGate(target)) return;
    const uid = getOrCreateDeviceUserId(target.userId);
    if (!isAuthorizedDirectChatUser(uid)) return;
    const effectiveName = (target.name || '').trim().replace(/\s+/g, ' ');
    if (!isValidRealDisplayName(effectiveName)) return;

    const key = `${uid}|${effectiveName}|${target.avatarUrl || ''}|${target.profileSyncVersion || 0}|${lastUpdatedAtRef.current}`;
    const now = Date.now();
    if (!force && key === lastSyncedKeyRef.current && now - lastProfileSyncAtRef.current < 60_000) {
      return;
    }

    lastSyncedKeyRef.current = key;
    lastProfileSyncAtRef.current = now;
    const payload: UserConfig = {
      ...target,
      userId: uid,
      name: effectiveName,
    };
    const syncOp = force ? syncChatUserProfile(payload) : ensureChatUserSynced(payload);
    syncOp.catch((err) => {
      console.warn('Chat user profile sync deferred:', err);
    });
  };

  // Trigger profile registration on initial mount, name/avatar change, AND whenever a new update push arrives (lastUpdatedAt)
  useEffect(() => {
    pushMemberProfile(user, lastUpdatedAt > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.userId, user.name, user.avatarUrl, user.isFirstTime, user.profileSyncVersion, lastUpdatedAt]);

  // Also re-sync active member when returning to tab or coming back online so older/offline sessions push automatically
  useEffect(() => {
    const handleOnline = () => pushMemberProfile(latestUserRef.current, true);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      pushMemberProfile(latestUserRef.current, false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  // Re-validate Listed Admin one-time access against Firestore-synced teamMembers
  useEffect(() => {
    if (!hasFirestoreSyncedRef.current || !teamChatAccess?.activated) return;
    const list = Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : [];
    const matched = list.find(
      (m) =>
        m.id === teamChatAccess.memberId ||
        m.userId.toLowerCase() === teamChatAccess.userId.toLowerCase()
    );
    if (!matched || matched.active === false) {
      setTeamChatAccess(null);
      try {
        localStorage.removeItem('studyverse_team_chat_access_v1');
      } catch {}
      return;
    }
    const nextChatId = getTeamAdminChatId(matched.userId);
    if (matched.name !== teamChatAccess.name || nextChatId !== teamChatAccess.chatId) {
      const updated: TeamChatAccessState = {
        ...teamChatAccess,
        name: matched.name || matched.userId,
        chatId: nextChatId,
      };
      setTeamChatAccess(updated);
      try {
        localStorage.setItem('studyverse_team_chat_access_v1', JSON.stringify(updated));
      } catch {}
    }
  }, [ownerConfig.teamMembers, teamChatAccess]);

  const authorizedAdminChatIds = useMemo(
    () =>
      (Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : [])
        .map((m) => getTeamAdminChatId(m.userId))
        .filter(Boolean),
    [ownerConfig.teamMembers]
  );

  const effectiveChatUserId = useMemo(
    () =>
      teamChatAccess?.activated && teamChatAccess.chatId
        ? teamChatAccess.chatId
        : getOrCreateDeviceUserId(user.userId),
    [teamChatAccess?.activated, teamChatAccess?.chatId, user.userId]
  );

  // Sync profile + arrival/leave for authorized chat participants (u_mwezhuoi_khdot8 or verified Listed Admin)
  useEffect(() => {
    if (!teamChatAccess?.activated || !teamChatAccess.chatId) return;
    syncChatUserProfile({
      userId: teamChatAccess.chatId,
      name: teamChatAccess.name || teamChatAccess.userId,
      avatarUrl: user.avatarUrl || '',
      isFirstTime: false,
      createdAt: teamChatAccess.activatedAt || Date.now(),
      profileSyncVersion: CURRENT_PROFILE_SYNC_VERSION,
    }).catch(() => false);
  }, [teamChatAccess?.activated, teamChatAccess?.chatId, teamChatAccess?.name, teamChatAccess?.userId, teamChatAccess?.activatedAt, user.avatarUrl]);

  // Trace arrival & leave telemetry ONLY for authorized chat participants
  useEffect(() => {
    const uid = effectiveChatUserId;
    const effectiveUser: UserConfig = teamChatAccess?.activated
      ? {
          ...user,
          userId: uid,
          name: teamChatAccess.name || user.name,
          isFirstTime: false,
        }
      : latestUserRef.current;

    if (
      isAdminView ||
      isAutomatedVisitor() ||
      (!teamChatAccess?.activated && !hasCompletedNameGate(user)) ||
      !isAuthorizedDirectChatUser(uid)
    ) {
      return;
    }
    trackVisitorEvent('enter', effectiveUser, 'Entered Site');

    const handleLeave = () => {
      trackVisitorEvent('leave', effectiveUser, 'Left Site');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        trackVisitorEvent('leave', effectiveUser, 'Left Site');
      } else {
        trackVisitorEvent('enter', effectiveUser, 'Returned to Site');
      }
    };

    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminView, effectiveChatUserId, user.userId, user.isFirstTime, user.name, user.profileSyncVersion, teamChatAccess?.activated, teamChatAccess?.name]);

  // Real-time chat subscription: Super Profile sees u_mwezhuoi_khdot8 + Listed Admins; Verified participants watch their own status
  useEffect(() => {
    if (superProfile?.activated) {
      const unsub = subscribeToAllChatUsers(setFirestoreChatUsers, undefined, authorizedAdminChatIds);
      setMyChatStatus(null);

      const syncFromServer = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (!superProfile.token) {
          setServerInboxAuthExpired(true);
          return;
        }
        fetchChatUsersFromServerApi(superProfile.token).then(({ users: srvUsers, authExpired }) => {
          setServerInboxAuthExpired(authExpired);
          if (!authExpired) {
            setServerChatUsers(srvUsers);
          }
        });
      };

      syncFromServer();
      const pollTimer = setInterval(syncFromServer, 5000);

      let inboxEventSource: EventSource | null = null;
      let reconnectTimer: number | null = null;
      let isDisposed = false;

      const connectInboxSse = () => {
        if (isDisposed || typeof window === 'undefined' || typeof EventSource === 'undefined') {
          return;
        }
        try {
          if (inboxEventSource) {
            inboxEventSource.close();
          }
          inboxEventSource = new EventSource(apiUrl('/api/chat-inbox-stream'));
          inboxEventSource.onmessage = (evt) => {
            try {
              const payload = JSON.parse(evt.data);
              if (
                payload?.userStatus &&
                typeof payload.userStatus.userId === 'string' &&
                isAuthorizedDirectChatUser(payload.userStatus.userId)
              ) {
                const incomingUser = payload.userStatus as ChatUserProfile;
                setServerChatUsers((prev) => mergeChatUserLists([incomingUser], prev));
              }
            } catch {
              // ignore malformed SSE event
            }
            syncFromServer();
          };
          inboxEventSource.onerror = () => {
            if (
              inboxEventSource &&
              inboxEventSource.readyState === EventSource.CLOSED &&
              !isDisposed
            ) {
              if (reconnectTimer === null) {
                reconnectTimer = window.setTimeout(() => {
                  reconnectTimer = null;
                  connectInboxSse();
                }, 3000);
              }
            }
          };
        } catch {
          inboxEventSource = null;
        }
      };

      connectInboxSse();

      const handleWakeup = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          syncFromServer();
        }
      };
      window.addEventListener('focus', handleWakeup);
      window.addEventListener('online', handleWakeup);
      document.addEventListener('visibilitychange', handleWakeup);

      return () => {
        isDisposed = true;
        clearInterval(pollTimer);
        if (reconnectTimer !== null) {
          window.clearTimeout(reconnectTimer);
        }
        window.removeEventListener('focus', handleWakeup);
        window.removeEventListener('online', handleWakeup);
        document.removeEventListener('visibilitychange', handleWakeup);
        if (inboxEventSource) {
          inboxEventSource.close();
        }
        unsub();
      };
    }
    setFirestoreChatUsers([]);
    setServerChatUsers([]);
    setServerInboxAuthExpired(false);
    const uid = effectiveChatUserId;
    if (!isAuthorizedDirectChatUser(uid)) {
      setMyChatStatus(null);
      return;
    }
    const unsub = subscribeToUserChatStatus(uid, setMyChatStatus);
    return () => unsub();
  }, [superProfile?.activated, superProfile?.token, effectiveChatUserId, authorizedAdminChatIds]);

  const canAccessDirectChat = useMemo(() => {
    return (
      Boolean(superProfile?.activated) ||
      Boolean(teamChatAccess?.activated) ||
      isAuthorizedDirectChatUser(effectiveChatUserId)
    );
  }, [superProfile?.activated, teamChatAccess?.activated, effectiveChatUserId]);

  const unreadChatCount = superProfile?.activated
    ? chatUsers.reduce((sum, u) => sum + (u.unreadByAdmin || 0), 0)
    : canAccessDirectChat
    ? myChatStatus?.unreadByUser || 0
    : 0;

  // Name setup modal state (strictly enforced once until a >2-letter real name is saved)
  const mustCompleteNameSetup =
    user.isFirstTime ||
    !isValidRealDisplayName(user.name) ||
    !hasCompletedFinalSyncEpoch(user);
  const [isNameModalOpen, setIsNameModalOpen] = useState<boolean>(mustCompleteNameSetup);

  // Save changes to localStorage & sync root canvas background color with active theme
  useEffect(() => {
    try {
      localStorage.setItem('app_theme', JSON.stringify(isDark));
      localStorage.setItem('app_theme_id', themeId);
    } catch {}
    document.documentElement.setAttribute('data-theme', themeId);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const themeCanvasBg =
      themeId === 'liquid-light'
        ? '#F0F4F8'
        : themeId === 'midnight-oled'
        ? '#000000'
        : themeId === 'cyber-neon'
        ? '#02100D'
        : themeId === 'sunset-rose'
        ? '#140614'
        : themeId === 'cosmic-purple'
        ? '#0D041A'
        : '#070913';
    document.documentElement.style.backgroundColor = themeCanvasBg;
    document.body.style.backgroundColor = themeCanvasBg;
  }, [isDark, themeId]);

  useEffect(() => {
    try {
      localStorage.setItem('app_user_config', JSON.stringify(user));
    } catch {}
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem('app_owner_config', JSON.stringify(ownerConfig));
    } catch {}
  }, [ownerConfig]);

  useEffect(() => {
    try {
      localStorage.setItem('app_modules', JSON.stringify(modules));
    } catch {}
  }, [modules]);

  // Route URL listener for /admin or #admin
  useEffect(() => {
    const handleLocationChange = () => {
      const path = window.location.pathname;
      const hash = window.location.hash;
      if (path.endsWith('/admin') || path === '/admin' || hash === '#admin' || hash === '#/admin') {
        setIsAdminView(true);
      } else {
        setIsAdminView(false);
      }
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const handleCloseAdmin = () => {
    if (window.location.hash === '#admin' || window.location.hash === '#/admin') {
      window.history.pushState({}, '', window.location.pathname);
    } else if (window.location.pathname.endsWith('/admin')) {
      const newPath = window.location.pathname.replace(/\/admin$/, '') || '/';
      window.history.pushState({}, '', newPath);
    }
    setIsAdminView(false);
  };

  const handleSaveName = (newName: string, newAvatarUrl: string) => {
    const uid = getOrCreateDeviceUserId(user.userId);
    const cleanName = newName.trim().replace(/\s+/g, ' ');
    const updatedUser: UserConfig = {
      userId: uid,
      name: cleanName,
      avatarUrl: newAvatarUrl,
      isFirstTime: false,
      createdAt: user.createdAt || Date.now(),
      profileSyncVersion: CURRENT_PROFILE_SYNC_VERSION,
    };
    markFinalSyncEpochCompleted(uid);
    try {
      localStorage.setItem('app_user_config', JSON.stringify(updatedUser));
    } catch {}
    setUser(updatedUser);
    setIsNameModalOpen(false);
    pushMemberProfile(updatedUser, true);
    trackVisitorEvent('enter', updatedUser, 'Entered Site');
  };

  const handleActivateSuperProfile = (next: SuperProfileState) => {
    setSuperProfile(next);
    try {
      localStorage.setItem('studyverse_super_profile_v1', JSON.stringify(next));
    } catch {}
  };

  const handleDeactivateSuperProfile = () => {
    setSuperProfile(null);
    try {
      localStorage.removeItem('studyverse_super_profile_v1');
    } catch {}
  };

  const handleActivateTeamChat = (next: TeamChatAccessState) => {
    setTeamChatAccess(next);
    try {
      localStorage.setItem('studyverse_team_chat_access_v1', JSON.stringify(next));
    } catch {}
  };

  const handleDeactivateTeamChat = () => {
    setTeamChatAccess(null);
    try {
      localStorage.removeItem('studyverse_team_chat_access_v1');
    } catch {}
  };

  const openChatModuleForVerified = () => {
    const chatMod =
      modules.find(
        (m) =>
          m.id === 1 ||
          m.iconName === 'MessageCircle' ||
          m.name.toLowerCase().includes('direct chat')
      ) || modules[0];
    if (chatMod) {
      releaseGpuLayers();
      setActiveTab('home');
      setActiveChatModule(chatMod);
    }
  };

  const handleSaveOwnerConfig = async (newConfig: OwnerConfig) => {
    const timestamp = Date.now();
    const safeConfig = sanitizeOwnerConfigForPublicSync(newConfig);
    setOwnerConfig(safeConfig);
    lastUpdatedAtRef.current = timestamp;
    setLastUpdatedAt(timestamp);

    try {
      localStorage.setItem('app_owner_config', JSON.stringify(safeConfig));
      localStorage.setItem('app_config_timestamp', String(timestamp));
    } catch (e) {
      console.warn('localStorage error', e);
    }

    // 1. Sync to Cloud Firestore (secret-free)
    saveGlobalConfigToFirestore(safeConfig, modules, timestamp).catch(err => {
      console.error('Failed to sync owner config to Firestore:', err);
    });

    // 2. Sync to Server backend using Bearer session token
    try {
      await apiFetch('/api/admin/owner', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          ownerConfig: safeConfig,
          updatedAt: timestamp,
        }),
      });
    } catch (err) {
      console.error('Failed to sync owner config to server:', err);
    }
  };

  const handleSaveModules = async (newModules: AppModule[]) => {
    const timestamp = Date.now();
    setModules(newModules);
    lastUpdatedAtRef.current = timestamp;
    setLastUpdatedAt(timestamp);

    try {
      localStorage.setItem('app_modules', JSON.stringify(newModules));
      localStorage.setItem('app_config_timestamp', String(timestamp));
    } catch (e) {
      console.warn('localStorage error', e);
    }

    // 1. Sync to Cloud Firestore (authoritative)
    saveGlobalConfigToFirestore(ownerConfig, newModules, timestamp).catch(err => {
      console.error('Failed to sync modules to Firestore:', err);
    });

    // 2. Sync to Server backend store.json using Bearer session token
    try {
      await apiFetch('/api/admin/modules', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          modules: newModules,
          updatedAt: timestamp,
        }),
      });
    } catch (err) {
      console.error('Failed to sync modules to server:', err);
    }
  };

  const handleResetDefaults = async () => {
    const timestamp = Date.now();
    const safeDefaultOwner = normalizeSecureOwnerConfig(DEFAULT_OWNER);
    try {
      const res = await apiFetch('/api/admin/reset', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ updatedAt: timestamp }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const safeOwner = normalizeSecureOwnerConfig(data.ownerConfig);
        setModules(data.modules);
        setOwnerConfig(safeOwner);
        setLastUpdatedAt(timestamp);
        localStorage.setItem('app_modules', JSON.stringify(data.modules));
        localStorage.setItem('app_owner_config', JSON.stringify(safeOwner));
        localStorage.setItem('app_config_timestamp', String(timestamp));
      } else {
        setModules(INITIAL_MODULES);
        setOwnerConfig(safeDefaultOwner);
      }
    } catch {
      setModules(INITIAL_MODULES);
      setOwnerConfig(safeDefaultOwner);
    }

    saveGlobalConfigToFirestore(safeDefaultOwner, INITIAL_MODULES, timestamp).catch(err => {
      console.error('Failed to reset config in Firestore:', err);
    });
  };

  const toggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const nextId: ThemeId = isDark ? 'liquid-light' : 'liquid-dark';

    if (!document.startViewTransition) {
      handleSelectTheme(nextId);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    const transition = document.startViewTransition(() => {
      handleSelectTheme(nextId);
    });

    transition.ready.then(() => {
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${radius}px at ${x}px ${y}px)`,
      ];

      document.documentElement.animate(
        {
          clipPath: isDark ? [...clipPath].reverse() : clipPath,
        },
        {
          duration: 600,
          easing: 'ease-in-out',
          pseudoElement: isDark
            ? '::view-transition-old(root)'
            : '::view-transition-new(root)',
        }
      );
    });
  };

  if (!isConfigLoaded && modules.length === 0) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center relative overflow-hidden ${
        isDark ? 'bg-[#070913] text-white' : 'bg-[#F4F6FB] text-gray-900'
      }`}>
        <div className="absolute top-1/4 left-1/3 w-80 h-80 rounded-full blur-[100px] bg-indigo-500/20 animate-liquid-1"></div>
        <div className="absolute bottom-1/4 right-1/3 w-80 h-80 rounded-full blur-[100px] bg-purple-500/20 animate-liquid-2"></div>
        
        <div className="relative z-10 flex flex-col items-center gap-4 p-8 rounded-[2rem] liquid-glass-surface bg-white/40 dark:bg-white/[0.04] border border-white/50 dark:border-white/10 shadow-2xl">
          <div className="w-14 h-14 rounded-full border-2 border-indigo-400/30 border-t-indigo-500 animate-spin flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 opacity-80 blur-xs"></div>
          </div>
          <span className="text-xs font-bold tracking-widest uppercase opacity-70">Loading StudyVerse</span>
        </div>
      </div>
    );
  }

  // If Admin Panel is requested via URL /admin or #admin
  if (isAdminView) {
    return (
      <AdminPanel
        modules={modules}
        ownerConfig={ownerConfig}
        glassSettings={glassSettings}
        onSaveModules={handleSaveModules}
        onSaveOwnerConfig={handleSaveOwnerConfig}
        onResetDefaults={handleResetDefaults}
        onClose={handleCloseAdmin}
        isDark={isDark}
      />
    );
  }

  // Dedicated Isolated Direct Chat Workspace: completely unmounts StudyVerse background UI & animations
  if (activeChatModule) {
    return (
      <>
        <DirectChatModal
          isOpen={true}
          module={activeChatModule}
          user={{ ...user, userId: getOrCreateDeviceUserId(user.userId) }}
          ownerConfig={ownerConfig}
          onSaveOwnerConfig={handleSaveOwnerConfig}
          isSuperProfile={Boolean(superProfile?.activated)}
          superProfileToken={superProfile?.token}
          teamChatAccess={teamChatAccess}
          serverAuthExpired={serverInboxAuthExpired}
          chatUsers={chatUsers}
          myChatStatus={myChatStatus}
          glassSettings={glassSettings}
          onUsersSynced={(syncedFirestore, syncedServer, isFullSync) => {
            if (syncedFirestore) {
              setFirestoreChatUsers((prev) =>
                isFullSync ? syncedFirestore : mergeChatUserLists(syncedFirestore, prev)
              );
            }
            if (syncedServer) {
              setServerChatUsers((prev) =>
                isFullSync ? syncedServer : mergeChatUserLists(syncedServer, prev)
              );
            }
          }}
          onUserDeleted={(deletedId) => {
            setFirestoreChatUsers((prev) => prev.filter((u) => u.userId !== deletedId));
            setServerChatUsers((prev) => prev.filter((u) => u.userId !== deletedId));
          }}
          isDark={isDark}
          onClose={() => setActiveChatModule(null)}
          onOpenNameModal={() => setIsNameModalOpen(true)}
          onOpenSuperProfile={() => {
            setSuperProfileModalMode('owner');
            setIsSuperProfileModalOpen(true);
          }}
          onOpenTeamChatAuth={() => {
            setSuperProfileModalMode('team_chat');
            setIsSuperProfileModalOpen(true);
          }}
        />

        <NameSetupModal
          isOpen={mustCompleteNameSetup || isNameModalOpen}
          currentName={user.name}
          currentAvatar={user.avatarUrl}
          isFirstTime={mustCompleteNameSetup}
          isDark={isDark}
          onSave={handleSaveName}
          onClose={() => {
            if (!mustCompleteNameSetup) setIsNameModalOpen(false);
          }}
        />

        <SuperProfileModal
          isOpen={isSuperProfileModalOpen}
          initialMode={superProfileModalMode}
          ownerConfig={ownerConfig}
          superProfile={superProfile}
          teamChatAccess={teamChatAccess}
          userAvatarUrl={user.avatarUrl}
          isDark={isDark}
          onClose={() => setIsSuperProfileModalOpen(false)}
          onActivate={handleActivateSuperProfile}
          onDeactivate={handleDeactivateSuperProfile}
          onActivateTeamChat={handleActivateTeamChat}
          onDeactivateTeamChat={handleDeactivateTeamChat}
          onOpenAdminInbox={() => setIsSuperProfileModalOpen(false)}
          onOpenDirectChat={() => setIsSuperProfileModalOpen(false)}
        />
      </>
    );
  }

  const getThemeBgClass = () => {
    switch (themeId) {
      case 'liquid-light':
        return 'bg-gradient-to-b from-[#F0F4F8] via-[#F8FAFC] to-[#EEF2F6] text-gray-900';
      case 'cyber-neon':
        return 'bg-gradient-to-b from-[#02100D] via-[#041B15] to-[#02100D] text-white';
      case 'sunset-rose':
        return 'bg-gradient-to-b from-[#140614] via-[#1E091E] to-[#120512] text-white';
      case 'midnight-oled':
        return 'bg-[#000000] text-white';
      case 'cosmic-purple':
        return 'bg-gradient-to-b from-[#0D041A] via-[#150729] to-[#0B0317] text-white';
      default:
        return 'bg-gradient-to-b from-[#070913] via-[#0B101E] to-[#070913] text-white';
    }
  };

  return (
    <div className={`min-h-screen font-sans pb-32 relative overflow-x-hidden transition-colors duration-500 selection:bg-indigo-500/30 ${getThemeBgClass()}`}>
      {/* Ambient Liquid Glass Floating Fluid Orbs - Always visible with zero-lag GPU compositing so glass cards refract rich colors on every phone */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0 transform-gpu" aria-hidden="true">
        {/* Liquid Orb 1 */}
        <div 
          className={`absolute -top-32 -left-28 w-[22rem] h-[22rem] sm:w-[28rem] sm:h-[28rem] rounded-full ${
            glassSettings.lowEndPerformanceMode ? 'blur-[24px]' : 'blur-[38px] sm:blur-[68px]'
          } animate-liquid-1 parallax-float-orbs transition-opacity duration-700 ${
            currentTheme.ambientColors.orb1
          } ${isDark ? 'opacity-70' : 'opacity-60'}`}
          style={{ transform: 'translate3d(0,0,0)' }}
        />
        {/* Liquid Orb 2 */}
        <div 
          className={`absolute top-1/3 -right-24 w-[22rem] h-[22rem] sm:w-[30rem] sm:h-[30rem] rounded-full ${
            glassSettings.lowEndPerformanceMode ? 'blur-[24px]' : 'blur-[38px] sm:blur-[70px]'
          } animate-liquid-2 parallax-float-orbs-alt transition-opacity duration-700 ${
            currentTheme.ambientColors.orb2
          } ${isDark ? 'opacity-65' : 'opacity-55'}`}
          style={{ transform: 'translate3d(0,0,0)' }}
        />
        {/* Liquid Orb 3 */}
        <div 
          className={`absolute -bottom-24 left-1/4 w-[20rem] h-[20rem] sm:w-[26rem] sm:h-[26rem] rounded-full ${
            glassSettings.lowEndPerformanceMode ? 'blur-[22px]' : 'blur-[36px] sm:blur-[64px]'
          } animate-liquid-3 parallax-float-orbs transition-opacity duration-700 ${
            currentTheme.ambientColors.orb3
          } ${isDark ? 'opacity-60' : 'opacity-50'}`}
          style={{ transform: 'translate3d(0,0,0)' }}
        />
      </div>

      {/* Top Loading Indicator Bar */}
      <YouTubeTopBar isLoading={isPageLoading} />

      <div className="relative z-10 max-w-xl mx-auto w-full">
        {/* Header */}
        <Header
          user={user}
          isDark={isDark}
          themeId={themeId}
          isUltraLite={Boolean(glassSettings.lowEndPerformanceMode)}
          onCycleTheme={handleCycleTheme}
          onToggleTheme={toggleTheme}
          onOpenNameModal={() => setIsNameModalOpen(true)}
          onToggleUltraLite={handleToggleUltraLite}
          onOpenGlassSettings={() => setIsGlassDrawerOpen(true)}
        />

        {/* Main Tab Views — Pre-mounted for 0ms instant switching & zero skeleton flicker when scrolling */}
        <div className="parallax-stage origin-center">
          <div className={activeTab === 'home' ? 'block animate-tab-enter' : 'hidden'}>
            <HomeTab
              modules={modules}
              ownerConfig={ownerConfig}
              isDark={isDark}
              themeId={themeId}
              isUltraLite={Boolean(glassSettings.lowEndPerformanceMode)}
              glassSettings={glassSettings}
              canUseDirectChat={canAccessDirectChat}
              onOpenDirectChat={(mod) => {
                if (!canAccessDirectChat) return;
                releaseGpuLayers();
                setActiveChatModule(mod);
              }}
              onTrackAction={(label) => {
                if (isAuthorizedDirectChatUser(effectiveChatUserId)) {
                  trackVisitorEvent('action', latestUserRef.current, label);
                }
              }}
              unreadChatCount={unreadChatCount}
            />
          </div>

          <div className={activeTab === 'owner' ? 'block animate-tab-enter' : 'hidden'}>
            <OwnerTab
              ownerConfig={ownerConfig}
              isDark={isDark}
              themeId={themeId}
              canUseDirectChat={canAccessDirectChat}
              onExploreModules={() => handleTabChange('home')}
              onContactOwner={() => {
                if (!canAccessDirectChat) return;
                openChatModuleForVerified();
              }}
              onOpenTeamChatAuth={() => {
                setSuperProfileModalMode('team_chat');
                setIsSuperProfileModalOpen(true);
              }}
            />
          </div>

          <div className={activeTab === 'profile' ? 'block animate-tab-enter' : 'hidden'}>
            <ProfileTab
              user={user}
              isDark={isDark}
              themeId={themeId}
              isUltraLite={Boolean(glassSettings.lowEndPerformanceMode)}
              glassSettings={glassSettings}
              onUpdateGlassSettings={setGlassSettings}
              onSelectTheme={handleSelectTheme}
              onOpenNameModal={() => setIsNameModalOpen(true)}
              onOpenGlassSettings={() => setIsGlassDrawerOpen(true)}
              onToggleUltraLite={handleToggleUltraLite}
              superProfile={superProfile}
              onOpenSuperProfile={() => {
                setSuperProfileModalMode('owner');
                setIsSuperProfileModalOpen(true);
              }}
              teamChatAccess={teamChatAccess}
              onOpenTeamChatAccess={() => {
                setSuperProfileModalMode('team_chat');
                setIsSuperProfileModalOpen(true);
              }}
              unreadChatCount={unreadChatCount}
              registeredUsersCount={chatUsers.length}
            />
          </div>
        </div>
      </div>

      {/* Name Setup / Edit Modal */}
      <NameSetupModal
        isOpen={mustCompleteNameSetup || isNameModalOpen}
        currentName={user.name}
        currentAvatar={user.avatarUrl}
        isFirstTime={mustCompleteNameSetup}
        isDark={isDark}
        onSave={handleSaveName}
        onClose={() => {
          if (!mustCompleteNameSetup) setIsNameModalOpen(false);
        }}
      />

      {/* Customizable Liquid Glass Studio Slide-in Drawer */}
      <GlassSettingsDrawer
        isOpen={isGlassDrawerOpen}
        onClose={() => setIsGlassDrawerOpen(false)}
        settings={glassSettings}
        onUpdateSettings={setGlassSettings}
        isDark={isDark}
      />

      {/* Apple Liquid Glass Capsule Bottom Navigation Bar with Sliding Bubble */}
      <LiquidCapsuleNavbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        ownerConfig={ownerConfig}
        isDark={isDark}
        themeId={themeId}
        isHidden={isSuperProfileModalOpen}
        glassSettings={glassSettings}
        onPressChange={setIsDockPressed}
      />

      {/* One-Time Device Super Profile & Listed Admin Chat Verification Modal */}
      <SuperProfileModal
        isOpen={isSuperProfileModalOpen}
        initialMode={superProfileModalMode}
        ownerConfig={ownerConfig}
        superProfile={superProfile}
        teamChatAccess={teamChatAccess}
        userAvatarUrl={user.avatarUrl}
        isDark={isDark}
        onClose={() => setIsSuperProfileModalOpen(false)}
        onActivate={handleActivateSuperProfile}
        onDeactivate={handleDeactivateSuperProfile}
        onActivateTeamChat={handleActivateTeamChat}
        onDeactivateTeamChat={handleDeactivateTeamChat}
        onOpenAdminInbox={() => {
          setIsSuperProfileModalOpen(false);
          openChatModuleForVerified();
        }}
        onOpenDirectChat={() => {
          setIsSuperProfileModalOpen(false);
          openChatModuleForVerified();
        }}
      />
    </div>
  );
}
