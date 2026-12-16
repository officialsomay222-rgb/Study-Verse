import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import {
  AppModule,
  AppRole,
  OwnerConfig,
  UserConfig,
  ThemeId,
  GlassSettings,
  DEFAULT_GLASS_SETTINGS,
  SuperProfileState,
  TeamChatAccessState,
  ChatUserProfile,
  RegisteredUserAccount,
} from './types';
import { INITIAL_MODULES, DEFAULT_OWNER, DEFAULT_USER } from './data';
import { THEME_OPTIONS } from './themes';
import { Header } from './components/Header';
import { HomeTab } from './components/HomeTab';
import { OwnerTab } from './components/OwnerTab';
import { ProfileTab } from './components/ProfileTab';
import { AuthGateModal } from './components/AuthGateModal';
import { NameSetupModal } from './components/NameSetupModal';
import { LiquidCapsuleNavbar } from './components/LiquidCapsuleNavbar';
import { YouTubeTopBar } from './components/YouTubeTopBar';
import {
  auth,
  onAuthStateChanged,
  FirebaseAuthUser,
  subscribeToGlobalConfig,
  saveGlobalConfigToFirestore,
  getOrCreateDeviceUserId,
  getTeamAdminChatId,
  syncChatUserProfile,
  ensureChatUserSynced,
  CURRENT_PROFILE_SYNC_VERSION,
  markFinalSyncEpochCompleted,
  isValidRealDisplayName,
  isAuthorizedDirectChatUser,
  subscribeToAllChatUsers,
  subscribeToUserChatStatus,
  subscribeToMyUserAccount,
  subscribeToAllRegisteredUsers,
  subscribeToLocalUserSession,
  getStoredUserSession,
  type StoredUserSession,
  signOutAppUser,
  updateMyUserProfile,
  computeEffectiveAppRole,
  evaluateAccountRestriction,
  testFirestoreConnection,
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

// Code-split heavy workspaces & modals for instant initial load & smooth scrolling
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const UserAdminPanel = lazy(() =>
  import('./components/UserAdminPanel').then((m) => ({ default: m.UserAdminPanel }))
);
const DirectChatModal = lazy(() =>
  import('./components/DirectChatModal').then((m) => ({ default: m.DirectChatModal }))
);
const SuperProfileModal = lazy(() =>
  import('./components/SuperProfileModal').then((m) => ({ default: m.SuperProfileModal }))
);
const GlassSettingsDrawer = lazy(() =>
  import('./components/GlassSettingsDrawer').then((m) => ({ default: m.GlassSettingsDrawer }))
);

const ADMIN_SESSION_STORAGE_KEY = 'studyverse_admin_session_v2';
const USER_ADMIN_SESSION_STORAGE_KEY = 'studyverse_user_admin_session_v1';

const isAdminRouteLocation = (): boolean => {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/\/+$/, '');
  return path === '/admin' || path.endsWith('/admin') || hash === '#admin' || hash === '#/admin';
};

const isUserAdminRouteLocation = (): boolean => {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/\/+$/, '');
  return path === '/user' || path.endsWith('/user') || hash === '#user' || hash === '#/user';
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
  const getSystemThemeId = (): ThemeId => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return 'liquid-dark';
    }
    if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'liquid-light';
    }
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'liquid-dark';
    }
    return 'liquid-dark';
  };

  // Theme Mode ('auto' tracks phone's system light/dark theme live; 'manual' uses user-chosen theme)
  const [themeMode, setThemeMode] = useState<'auto' | 'manual'>(() => {
    try {
      const savedMode = localStorage.getItem('app_theme_mode');
      return savedMode === 'manual' ? 'manual' : 'auto';
    } catch {
      return 'auto';
    }
  });

  // Theme state (Supports 6 Liquid Glass Themes + Auto Phone Light/Dark Detection)
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    try {
      const savedMode = localStorage.getItem('app_theme_mode');
      if (savedMode === 'manual') {
        const savedId = localStorage.getItem('app_theme_id') as ThemeId | null;
        if (savedId && THEME_OPTIONS.some(t => t.id === savedId)) {
          return savedId;
        }
        const savedDark = localStorage.getItem('app_theme');
        if (savedDark !== null) {
          return JSON.parse(savedDark) ? 'liquid-dark' : 'liquid-light';
        }
      }
    } catch {
      // ignore
    }
    return getSystemThemeId();
  });

  const isDark = themeId !== 'liquid-light';
  const currentTheme = THEME_OPTIONS.find(t => t.id === themeId) || THEME_OPTIONS[0];

  const handleSelectTheme = (id: ThemeId) => {
    setThemeMode('manual');
    setThemeId(id);
    try {
      localStorage.setItem('app_theme_mode', 'manual');
      localStorage.setItem('app_theme_id', id);
      localStorage.setItem('app_theme', JSON.stringify(id !== 'liquid-light'));
    } catch {}
  };

  const handleEnableAutoTheme = () => {
    const sysId = getSystemThemeId();
    setThemeMode('auto');
    setThemeId(sysId);
    try {
      localStorage.setItem('app_theme_mode', 'auto');
      localStorage.setItem('app_theme_id', sysId);
      localStorage.setItem('app_theme', JSON.stringify(sysId !== 'liquid-light'));
    } catch {}
  };

  const handleCycleTheme = () => {
    const currentIndex = THEME_OPTIONS.findIndex(t => t.id === themeId);
    const nextIndex = (currentIndex + 1) % THEME_OPTIONS.length;
    handleSelectTheme(THEME_OPTIONS[nextIndex].id);
  };

  // Live listener: automatically switch app between White (liquid-light) & Black (liquid-dark) when phone system theme changes
  useEffect(() => {
    if (themeMode !== 'auto' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const syncToPhoneTheme = () => {
      const nextSysTheme = getSystemThemeId();
      setThemeId((prev) => (prev === nextSysTheme ? prev : nextSysTheme));
    };

    syncToPhoneTheme();

    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const lightQuery = window.matchMedia('(prefers-color-scheme: light)');

    if (typeof darkQuery.addEventListener === 'function') {
      darkQuery.addEventListener('change', syncToPhoneTheme);
      lightQuery.addEventListener('change', syncToPhoneTheme);
    } else {
      // Fallback for older Android WebViews
      darkQuery.addListener?.(syncToPhoneTheme);
      lightQuery.addListener?.(syncToPhoneTheme);
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState !== 'hidden') {
        syncToPhoneTheme();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (typeof darkQuery.removeEventListener === 'function') {
        darkQuery.removeEventListener('change', syncToPhoneTheme);
        lightQuery.removeEventListener('change', syncToPhoneTheme);
      } else {
        darkQuery.removeListener?.(syncToPhoneTheme);
        lightQuery.removeListener?.(syncToPhoneTheme);
      }
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [themeMode]);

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
  const [myChatStatus, setMyChatStatus] = useState<ChatUserProfile | null>(null);

  // Firebase Auth + Firestore Native User Session state (4-Tier RBAC)
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseAuthUser, setFirebaseAuthUser] = useState<FirebaseAuthUser | null>(null);
  const [localUserSession, setLocalUserSession] = useState<StoredUserSession | null>(() =>
    getStoredUserSession()
  );
  const [myUserAccount, setMyUserAccount] = useState<RegisteredUserAccount | null>(null);
  const [suspendedNotice, setSuspendedNotice] = useState<string>('');
  const [ownerPromotedAdminChatIds, setOwnerPromotedAdminChatIds] = useState<string[]>([]);
  const [ownerPromotedAdmins, setOwnerPromotedAdmins] = useState<RegisteredUserAccount[]>([]);

  const activeUserUid = localUserSession?.uid || firebaseAuthUser?.uid || null;

  const chatUsers = firestoreChatUsers;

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

  // Route / Admin & Owner-Only /user Directory states
  const [isAdminView, setIsAdminView] = useState<boolean>(() => isAdminRouteLocation());
  const [isUserAdminView, setIsUserAdminView] = useState<boolean>(() => isUserAdminRouteLocation());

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

  // Owner state (normalized to strip any legacy plaintext keys and enforce 4+ digit SHA-256 hash)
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
  const hasLiveFirestoreServerConfigRef = useRef<boolean>(false);
  const lastLocalConfigSaveAtRef = useRef<number>(0);
  const pendingLocalConfigWritesRef = useRef<number>(0);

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

  const latestOwnerConfigRef = useRef<OwnerConfig>(ownerConfig);
  const latestModulesRef = useRef<AppModule[]>(modules);
  useEffect(() => {
    latestOwnerConfigRef.current = ownerConfig;
  }, [ownerConfig]);
  useEffect(() => {
    latestModulesRef.current = modules;
  }, [modules]);

  // Fetch global config from Firestore on mount for live multi-user sync
  useEffect(() => {
    const unsubscribe = subscribeToGlobalConfig(
      (data, meta) => {
        if (!data) {
          setIsConfigLoaded(true);
          return;
        }
        const isLiveServerSnapshot = Boolean(meta && !meta.fromCache);
        if (isLiveServerSnapshot) {
          hasLiveFirestoreServerConfigRef.current = true;
        }
        const incomingTime = typeof data.updatedAt === 'number' ? data.updatedAt : 0;
        const justSavedLocally =
          pendingLocalConfigWritesRef.current > 0 ||
          Date.now() - lastLocalConfigSaveAtRef.current < 3000;
        // Always accept authoritative live server updates (immune to device clock skew / stale localStorage),
        // unless this tab has an in-flight / just-completed local Admin write.
        const shouldApply =
          (isLiveServerSnapshot && !justSavedLocally) ||
          !hasFirestoreSyncedRef.current ||
          incomingTime >= lastUpdatedAtRef.current ||
          lastUpdatedAtRef.current === 0;

        if (shouldApply) {
          hasFirestoreSyncedRef.current = true;
          if (data.ownerConfig) {
            const safeOwner = normalizeSecureOwnerConfig(data.ownerConfig);
            latestOwnerConfigRef.current = safeOwner;
            setOwnerConfig(safeOwner);
          }
          if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
            const normalized = normalizeModulesForDirectChat(data.modules);
            latestModulesRef.current = normalized;
            setModules(normalized);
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

  // Validate Firestore connection on startup
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Listen to Firebase Auth state AND reactive Firestore user session continuously
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseAuthUser(fbUser);
      setAuthReady(true);
    });
    const unsubLocal = subscribeToLocalUserSession((sess) => {
      setLocalUserSession(sess);
    });
    return () => {
      unsubAuth();
      unsubLocal();
    };
  }, []);

  // Subscribe to signed-in user's Firestore account doc (/users/{uid})
  useEffect(() => {
    if (!activeUserUid) {
      setMyUserAccount(null);
      return;
    }
    const unsub = subscribeToMyUserAccount(activeUserUid, (account) => {
      setMyUserAccount(account);
    });
    return () => unsub();
  }, [activeUserUid]);

  // Owner-only: track promoted Firebase Admins & their chat room IDs so Direct Chat inbox includes them
  useEffect(() => {
    if (!superProfile?.activated) {
      setOwnerPromotedAdminChatIds([]);
      setOwnerPromotedAdmins([]);
      return;
    }
    const unsub = subscribeToAllRegisteredUsers((accounts) => {
      const rolesMap = latestOwnerConfigRef.current.userRoles || {};
      const promoted = accounts.filter((acc) => {
        const ov = rolesMap[acc.uid];
        const effRole = ov?.role || acc.role || 'user';
        const restriction = evaluateAccountRestriction({
          status: ov?.status || acc.status,
          banUntil: ov ? (ov.banUntil ?? null) : (acc.banUntil ?? null),
          banReason: ov?.banReason || acc.banReason || '',
        });
        return effRole === 'admin' && !restriction.isBlocked;
      });
      setOwnerPromotedAdmins(promoted);
      setOwnerPromotedAdminChatIds(
        promoted.map((acc) => getTeamAdminChatId(acc.username)).filter(Boolean)
      );
    });
    return () => unsub();
  }, [superProfile?.activated, ownerConfig.userRoles]);

  // Compute authoritative 4-tier RBAC role (owner | admin | vip | user)
  const {
    role: appRole,
    isDisabled: isAccountDisabled,
    restrictionMessage,
  } = useMemo(
    () =>
      computeEffectiveAppRole({
        superProfile,
        teamChatAccess,
        userDoc: myUserAccount,
        ownerConfig,
        authUid: activeUserUid,
      }),
    [superProfile, teamChatAccess, myUserAccount, ownerConfig, activeUserUid]
  );

  // Immediately kick paused, banned, or removed accounts back to Auth Gate with exact reason/time
  useEffect(() => {
    if (isAccountDisabled && activeUserUid && !superProfile?.activated) {
      setSuspendedNotice(
        restrictionMessage ||
          'Your account access is currently restricted by the Owner. Contact the Owner for access.'
      );
      setActiveChatModule(null);
      setMyUserAccount(null);
      void signOutAppUser();
    }
  }, [isAccountDisabled, restrictionMessage, activeUserUid, superProfile?.activated]);

  // Keep user display config synced with active authenticated identity
  useEffect(() => {
    if (superProfile?.activated) {
      setUser((prev) => {
        const nextName = ownerConfig.name || prev.name || 'Owner';
        const nextAvatar = ownerConfig.avatarUrl || prev.avatarUrl || '';
        const nextUsername = superProfile.username || ownerConfig.ownerId || 'owner';
        if (
          prev.name === nextName &&
          prev.avatarUrl === nextAvatar &&
          prev.username === nextUsername &&
          prev.role === 'owner' &&
          !prev.isFirstTime
        ) {
          return prev;
        }
        return {
          ...prev,
          name: nextName,
          avatarUrl: nextAvatar,
          username: nextUsername,
          email: undefined,
          authUid: undefined,
          role: 'owner',
          isFirstTime: false,
        };
      });
      return;
    }

    if (myUserAccount) {
      setUser((prev) => {
        const nextName = myUserAccount.displayName || prev.name || myUserAccount.username;
        const nextAvatar = myUserAccount.avatarUrl || prev.avatarUrl || '';
        if (
          prev.name === nextName &&
          prev.avatarUrl === nextAvatar &&
          prev.username === myUserAccount.username &&
          prev.email === myUserAccount.email &&
          prev.authUid === myUserAccount.uid &&
          prev.role === appRole &&
          !prev.isFirstTime
        ) {
          return prev;
        }
        return {
          ...prev,
          name: nextName,
          avatarUrl: nextAvatar,
          username: myUserAccount.username,
          email: myUserAccount.email,
          authUid: myUserAccount.uid,
          role: appRole,
          isFirstTime: false,
          profileSyncVersion: CURRENT_PROFILE_SYNC_VERSION,
        };
      });
      return;
    }

    if (teamChatAccess?.activated) {
      setUser((prev) => {
        const nextName = teamChatAccess.name || teamChatAccess.userId;
        if (
          prev.name === nextName &&
          prev.username === teamChatAccess.userId &&
          prev.role === 'admin' &&
          !prev.isFirstTime
        ) {
          return prev;
        }
        return {
          ...prev,
          name: nextName,
          username: teamChatAccess.userId,
          email: undefined,
          authUid: undefined,
          role: 'admin',
          isFirstTime: false,
        };
      });
    }
  }, [
    superProfile?.activated,
    superProfile?.username,
    ownerConfig.name,
    ownerConfig.avatarUrl,
    ownerConfig.ownerId,
    myUserAccount,
    teamChatAccess?.activated,
    teamChatAccess?.name,
    teamChatAccess?.userId,
    appRole,
  ]);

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
      Array.from(
        new Set([
          ...(Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : []).map((m) =>
            getTeamAdminChatId(m.userId)
          ),
          ...ownerPromotedAdminChatIds,
        ].filter(Boolean))
      ),
    [ownerConfig.teamMembers, ownerPromotedAdminChatIds]
  );

  // Merge Listed Team Admin PIN access OR Owner-promoted Firebase Admin access for Direct Chat
  const effectiveTeamChatAccess = useMemo<TeamChatAccessState | null>(() => {
    if (teamChatAccess?.activated && teamChatAccess.chatId) {
      return teamChatAccess;
    }
    if (appRole === 'admin' && myUserAccount?.username) {
      const chatId = getTeamAdminChatId(myUserAccount.username);
      if (chatId) {
        return {
          activated: true,
          memberId: myUserAccount.uid,
          userId: myUserAccount.username,
          name: myUserAccount.displayName || myUserAccount.username,
          chatId,
          activatedAt: myUserAccount.createdAt || Date.now(),
        };
      }
    }
    return null;
  }, [teamChatAccess, appRole, myUserAccount]);

  const effectiveChatUserId = useMemo(
    () =>
      effectiveTeamChatAccess?.activated && effectiveTeamChatAccess.chatId
        ? effectiveTeamChatAccess.chatId
        : getOrCreateDeviceUserId(user.userId),
    [effectiveTeamChatAccess?.activated, effectiveTeamChatAccess?.chatId, user.userId]
  );

  // Sync profile for verified Admin direct chat participants (Listed Team Admins + Promoted Firebase Admins)
  useEffect(() => {
    if (!effectiveTeamChatAccess?.activated || !effectiveTeamChatAccess.chatId) return;
    syncChatUserProfile({
      userId: effectiveTeamChatAccess.chatId,
      name: effectiveTeamChatAccess.name || effectiveTeamChatAccess.userId,
      avatarUrl: user.avatarUrl || '',
      isFirstTime: false,
      createdAt: effectiveTeamChatAccess.activatedAt || Date.now(),
      profileSyncVersion: CURRENT_PROFILE_SYNC_VERSION,
    }).catch(() => false);
  }, [
    effectiveTeamChatAccess?.activated,
    effectiveTeamChatAccess?.chatId,
    effectiveTeamChatAccess?.name,
    effectiveTeamChatAccess?.userId,
    effectiveTeamChatAccess?.activatedAt,
    user.avatarUrl,
  ]);

  // Trace arrival & leave telemetry ONLY for authorized chat participants
  useEffect(() => {
    const uid = effectiveChatUserId;
    const effectiveUser: UserConfig = effectiveTeamChatAccess?.activated
      ? {
          ...user,
          userId: uid,
          name: effectiveTeamChatAccess.name || user.name,
          isFirstTime: false,
        }
      : latestUserRef.current;

    if (
      isAdminView ||
      isUserAdminView ||
      isAutomatedVisitor() ||
      (!effectiveTeamChatAccess?.activated && !hasCompletedNameGate(user)) ||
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
  }, [
    isAdminView,
    isUserAdminView,
    effectiveChatUserId,
    user.userId,
    user.isFirstTime,
    user.name,
    user.profileSyncVersion,
    effectiveTeamChatAccess?.activated,
    effectiveTeamChatAccess?.name,
  ]);

  // Real-time 100% Firestore chat subscription: Owner sees Admins; Verified Admins watch their own room status
  useEffect(() => {
    if (superProfile?.activated) {
      setMyChatStatus(null);
      const unsub = subscribeToAllChatUsers(
        setFirestoreChatUsers,
        undefined,
        authorizedAdminChatIds
      );
      return () => unsub();
    }
    setFirestoreChatUsers([]);
    const uid = effectiveChatUserId;
    if (!isAuthorizedDirectChatUser(uid)) {
      setMyChatStatus(null);
      return;
    }
    const unsub = subscribeToUserChatStatus(uid, setMyChatStatus);
    return () => unsub();
  }, [superProfile?.activated, effectiveChatUserId, authorizedAdminChatIds]);

  const canAccessDirectChat = useMemo(() => {
    return (
      appRole === 'owner' ||
      (appRole === 'admin' &&
        Boolean(effectiveTeamChatAccess?.activated) &&
        isAuthorizedDirectChatUser(effectiveChatUserId))
    );
  }, [appRole, effectiveTeamChatAccess?.activated, effectiveChatUserId]);

  useEffect(() => {
    if (!canAccessDirectChat && activeChatModule) {
      setActiveChatModule(null);
    }
  }, [canAccessDirectChat, activeChatModule]);

  const unreadChatCount = superProfile?.activated
    ? chatUsers.reduce((sum, u) => sum + (u.unreadByAdmin || 0), 0)
    : canAccessDirectChat
    ? myChatStatus?.unreadByUser || 0
    : 0;

  // Profile Edit Modal state (Onboarding is now enforced by AuthGateModal)
  const [isNameModalOpen, setIsNameModalOpen] = useState<boolean>(false);

  const isAuthenticatedSession =
    Boolean(superProfile?.activated) ||
    Boolean(teamChatAccess?.activated) ||
    (Boolean(activeUserUid) && !isAccountDisabled);

  const adminPreAuthSession = useMemo(() => {
    if (superProfile?.activated) {
      return {
        role: 'owner' as const,
        userId: superProfile.username || ownerConfig.ownerId || 'owner',
        displayName: ownerConfig.name || 'Owner',
      };
    }
    if (effectiveTeamChatAccess?.activated) {
      return {
        role: 'team' as const,
        userId: effectiveTeamChatAccess.userId,
        displayName: effectiveTeamChatAccess.name || effectiveTeamChatAccess.userId,
      };
    }
    return null;
  }, [superProfile?.activated, superProfile?.username, ownerConfig.ownerId, ownerConfig.name, effectiveTeamChatAccess]);

  // Save changes to localStorage & sync root canvas background color with active theme
  useEffect(() => {
    try {
      localStorage.setItem('app_theme', JSON.stringify(isDark));
      localStorage.setItem('app_theme_id', themeId);
      localStorage.setItem('app_theme_mode', themeMode);
    } catch {}
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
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

    const themeColorMeta = document.querySelector('meta[name="theme-color"]:not([media])') as HTMLMetaElement | null;
    if (themeColorMeta) {
      themeColorMeta.content = themeCanvasBg;
    } else {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = themeCanvasBg;
      document.head.appendChild(meta);
    }
  }, [isDark, themeId, themeMode]);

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

  // Route URL listener for /admin, #admin, /user, and #user
  useEffect(() => {
    const handleLocationChange = () => {
      setIsAdminView(isAdminRouteLocation());
      setIsUserAdminView(isUserAdminRouteLocation());
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setIsUserAdminView(false);
    setIsAdminView(true);
    try {
      const cleanBase = window.location.pathname.replace(/\/(admin|user)\/?$/, '') || '';
      window.history.pushState({}, '', `${cleanBase}/admin`);
    } catch {
      // ignore history restrictions
    }
  }, []);

  const handleOpenUserAdmin = useCallback(() => {
    setIsAdminView(false);
    setIsUserAdminView(true);
    try {
      const cleanBase = window.location.pathname.replace(/\/(admin|user)\/?$/, '') || '';
      window.history.pushState({}, '', `${cleanBase}/user`);
    } catch {
      // ignore history restrictions
    }
  }, []);

  const handleCloseAdmin = useCallback(() => {
    try {
      const hash = window.location.hash.replace(/\/+$/, '');
      if (hash === '#admin' || hash === '#/admin') {
        window.history.pushState({}, '', window.location.pathname);
      } else if (/\/admin\/?$/.test(window.location.pathname)) {
        const newPath = window.location.pathname.replace(/\/admin\/?$/, '') || '/';
        window.history.pushState({}, '', newPath);
      }
    } catch {
      // ignore
    }
    setIsAdminView(false);
  }, []);

  const handleCloseUserAdmin = useCallback(() => {
    try {
      const hash = window.location.hash.replace(/\/+$/, '');
      if (hash === '#user' || hash === '#/user') {
        window.history.pushState({}, '', window.location.pathname);
      } else if (/\/user\/?$/.test(window.location.pathname)) {
        const newPath = window.location.pathname.replace(/\/user\/?$/, '') || '/';
        window.history.pushState({}, '', newPath);
      }
    } catch {
      // ignore
    }
    setIsUserAdminView(false);
  }, []);

  const handleSaveName = (newName: string, newAvatarUrl: string) => {
    const uid = getOrCreateDeviceUserId(user.userId);
    const cleanName = newName.trim().replace(/\s+/g, ' ');
    const updatedUser: UserConfig = {
      ...user,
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
    if (activeUserUid) {
      void updateMyUserProfile(activeUserUid, {
        displayName: cleanName,
        avatarUrl: newAvatarUrl,
      });
    }
    trackVisitorEvent('enter', updatedUser, 'Entered Site');
  };

  const handleSignOut = async () => {
    setSuspendedNotice('');
    setActiveChatModule(null);
    setIsAdminView(false);
    setIsUserAdminView(false);
    setIsSuperProfileModalOpen(false);
    setSuperProfile(null);
    setTeamChatAccess(null);
    setMyUserAccount(null);
    setActiveTab('home');
    try {
      localStorage.removeItem('studyverse_super_profile_v1');
      localStorage.removeItem('studyverse_team_chat_access_v1');
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      sessionStorage.removeItem(USER_ADMIN_SESSION_STORAGE_KEY);
      sessionStorage.removeItem('admin_authenticated');
    } catch {}
    await signOutAppUser();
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

  const handleSaveOwnerConfig = async (newConfig: OwnerConfig): Promise<boolean> => {
    const timestamp = Math.max(Date.now(), lastUpdatedAtRef.current + 1);
    const safeConfig = sanitizeOwnerConfigForPublicSync(newConfig);
    pendingLocalConfigWritesRef.current += 1;
    lastLocalConfigSaveAtRef.current = Date.now();
    latestOwnerConfigRef.current = safeConfig;
    setOwnerConfig(safeConfig);
    lastUpdatedAtRef.current = timestamp;
    setLastUpdatedAt(timestamp);

    try {
      localStorage.setItem('app_owner_config', JSON.stringify(safeConfig));
      localStorage.setItem('app_config_timestamp', String(timestamp));
    } catch (e) {
      console.warn('localStorage error', e);
    }

    // Sync directly to Cloud Firestore (authoritative, awaited so AdminPanel knows status)
    try {
      const firestoreOk = await saveGlobalConfigToFirestore(
        safeConfig,
        latestModulesRef.current,
        timestamp
      ).catch((err) => {
        console.error('Failed to sync owner config to Firestore:', err);
        return false;
      });
      return firestoreOk;
    } finally {
      lastLocalConfigSaveAtRef.current = Date.now();
      pendingLocalConfigWritesRef.current = Math.max(0, pendingLocalConfigWritesRef.current - 1);
    }
  };

  const handleSaveModules = async (newModules: AppModule[]): Promise<boolean> => {
    const timestamp = Math.max(Date.now(), lastUpdatedAtRef.current + 1);
    pendingLocalConfigWritesRef.current += 1;
    lastLocalConfigSaveAtRef.current = Date.now();
    latestModulesRef.current = newModules;
    setModules(newModules);
    lastUpdatedAtRef.current = timestamp;
    setLastUpdatedAt(timestamp);

    try {
      localStorage.setItem('app_modules', JSON.stringify(newModules));
      localStorage.setItem('app_config_timestamp', String(timestamp));
    } catch (e) {
      console.warn('localStorage error', e);
    }

    // Sync directly to Cloud Firestore (authoritative, awaited so AdminPanel knows status)
    try {
      const firestoreOk = await saveGlobalConfigToFirestore(
        latestOwnerConfigRef.current,
        newModules,
        timestamp
      ).catch((err) => {
        console.error('Failed to sync modules to Firestore:', err);
        return false;
      });
      return firestoreOk;
    } finally {
      lastLocalConfigSaveAtRef.current = Date.now();
      pendingLocalConfigWritesRef.current = Math.max(0, pendingLocalConfigWritesRef.current - 1);
    }
  };

  const handleResetDefaults = async () => {
    const timestamp = Math.max(Date.now(), lastUpdatedAtRef.current + 1);
    lastLocalConfigSaveAtRef.current = Date.now();
    const nextOwner = sanitizeOwnerConfigForPublicSync(normalizeSecureOwnerConfig(DEFAULT_OWNER));
    const nextMods = INITIAL_MODULES;

    latestOwnerConfigRef.current = nextOwner;
    latestModulesRef.current = nextMods;
    setModules(nextMods);
    setOwnerConfig(nextOwner);
    lastUpdatedAtRef.current = timestamp;
    setLastUpdatedAt(timestamp);

    try {
      localStorage.setItem('app_modules', JSON.stringify(nextMods));
      localStorage.setItem('app_owner_config', JSON.stringify(nextOwner));
      localStorage.setItem('app_config_timestamp', String(timestamp));
    } catch {}

    await saveGlobalConfigToFirestore(nextOwner, nextMods, timestamp).catch((err) => {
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

  const lazyFallback = (
    <div
      className={`min-h-[100dvh] flex flex-col items-center justify-center ${
        isDark ? 'bg-[#090D16] text-slate-200' : 'bg-[#F8FAFC] text-slate-800'
      }`}
    >
      <div className="w-10 h-10 rounded-full border-2 border-indigo-500/25 border-t-indigo-500 animate-spin" />
    </div>
  );

  if (
    (!isConfigLoaded && modules.length === 0) ||
    (!isAdminView && !isUserAdminView && !authReady && !superProfile?.activated && !teamChatAccess?.activated)
  ) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center relative overflow-hidden ${
        isDark ? 'bg-[#070913] text-white' : 'bg-[#F4F6FB] text-gray-900'
      }`}>
        <div className="relative z-10 flex flex-col items-center gap-4 p-8 rounded-[2rem] liquid-glass-surface bg-white/40 dark:bg-white/[0.04] border border-white/50 dark:border-white/10 shadow-2xl">
          <div className="w-14 h-14 rounded-full border-2 border-indigo-400/30 border-t-indigo-500 animate-spin flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 opacity-80"></div>
          </div>
          <span className="text-xs font-bold tracking-widest uppercase opacity-70">Loading StudyVerse</span>
        </div>
      </div>
    );
  }

  // Dedicated Owner-Only /user Live Registered Users Directory Panel
  if (isUserAdminView) {
    return (
      <Suspense fallback={lazyFallback}>
        <UserAdminPanel
          ownerConfig={ownerConfig}
          glassSettings={glassSettings}
          preAuthenticatedOwner={
            superProfile?.activated
              ? {
                  userId: superProfile.username || ownerConfig.ownerId || 'owner',
                  displayName: ownerConfig.name || 'Owner',
                }
              : null
          }
          onSaveOwnerConfig={handleSaveOwnerConfig}
          onOwnerAuthenticated={handleActivateSuperProfile}
          onOpenPortalAdmin={handleOpenAdmin}
          onClose={handleCloseUserAdmin}
          isDark={isDark}
        />
      </Suspense>
    );
  }

  // If Admin Panel is requested via URL /admin, #admin, or Owner/Admin workspace shortcut
  if (isAdminView) {
    return (
      <Suspense fallback={lazyFallback}>
        <AdminPanel
          modules={modules}
          ownerConfig={ownerConfig}
          glassSettings={glassSettings}
          preAuthenticatedSession={adminPreAuthSession}
          onSaveModules={handleSaveModules}
          onSaveOwnerConfig={handleSaveOwnerConfig}
          onResetDefaults={handleResetDefaults}
          onOpenUserAdmin={handleOpenUserAdmin}
          onClose={handleCloseAdmin}
          isDark={isDark}
        />
      </Suspense>
    );
  }

  // Mandatory Full-App Authentication Gate
  if (!isAuthenticatedSession) {
    return (
      <AuthGateModal
        ownerConfig={ownerConfig}
        isDark={isDark}
        glassSettings={glassSettings}
        suspendedMessage={suspendedNotice}
        onUserAuthenticated={(account) => {
          setSuspendedNotice('');
          setMyUserAccount(account);
          setUser((prev) => ({
            ...prev,
            name: account.displayName,
            avatarUrl: account.avatarUrl,
            username: account.username,
            email: account.email,
            authUid: account.uid,
            role: account.role,
            isFirstTime: false,
            profileSyncVersion: CURRENT_PROFILE_SYNC_VERSION,
          }));
        }}
        onOwnerAuthenticated={(nextSuper) => {
          setSuspendedNotice('');
          handleActivateSuperProfile(nextSuper);
        }}
        onTeamAdminAuthenticated={(nextTeam) => {
          setSuspendedNotice('');
          handleActivateTeamChat(nextTeam);
        }}
      />
    );
  }

  // Dedicated Isolated Direct Chat Workspace: only accessible to verified Owner or Admin
  if (activeChatModule && canAccessDirectChat) {
    return (
      <Suspense fallback={lazyFallback}>
        <DirectChatModal
          isOpen={true}
          module={activeChatModule}
          user={{ ...user, userId: getOrCreateDeviceUserId(user.userId) }}
          ownerConfig={ownerConfig}
          onSaveOwnerConfig={handleSaveOwnerConfig}
          isSuperProfile={Boolean(superProfile?.activated)}
          superProfileToken={superProfile?.token}
          teamChatAccess={effectiveTeamChatAccess}
          promotedAdmins={ownerPromotedAdmins}
          chatUsers={chatUsers}
          myChatStatus={myChatStatus}
          glassSettings={glassSettings}
          onUsersSynced={(syncedFirestore, _syncedServer, isFullSync) => {
            if (syncedFirestore) {
              setFirestoreChatUsers((prev) =>
                isFullSync ? syncedFirestore : mergeChatUserLists(syncedFirestore, prev)
              );
            }
          }}
          onUserDeleted={(deletedId) => {
            setFirestoreChatUsers((prev) => prev.filter((u) => u.userId !== deletedId));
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
          isOpen={isNameModalOpen}
          currentName={user.name}
          currentAvatar={user.avatarUrl}
          isFirstTime={false}
          isDark={isDark}
          onSave={handleSaveName}
          onClose={() => setIsNameModalOpen(false)}
        />

        {isSuperProfileModalOpen && (
          <SuperProfileModal
            isOpen={isSuperProfileModalOpen}
            initialMode={superProfileModalMode}
            ownerConfig={ownerConfig}
            superProfile={superProfile}
            teamChatAccess={effectiveTeamChatAccess}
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
        )}
      </Suspense>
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
      {/* Ambient Background Layer: Zero-blur pure radial gradients in Ultra-Lite / 120 FPS mode to eliminate GPU scroll lag */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
        {glassSettings.lowEndPerformanceMode ? (
          <>
            <div
              className="absolute -top-32 -left-28 w-[26rem] h-[26rem] rounded-full"
              style={{
                background: isDark
                  ? 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, rgba(99, 102, 241, 0.06) 45%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(99, 102, 241, 0.16) 0%, rgba(99, 102, 241, 0.04) 45%, transparent 72%)',
              }}
            />
            <div
              className="absolute top-1/3 -right-24 w-[26rem] h-[26rem] rounded-full"
              style={{
                background: isDark
                  ? 'radial-gradient(circle, rgba(6, 182, 212, 0.18) 0%, rgba(139, 92, 246, 0.05) 45%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(6, 182, 212, 0.14) 0%, rgba(139, 92, 246, 0.04) 45%, transparent 72%)',
              }}
            />
          </>
        ) : (
          <>
            <div
              className={`absolute -top-32 -left-28 w-[22rem] h-[22rem] sm:w-[28rem] sm:h-[28rem] rounded-full blur-[38px] sm:blur-[68px] animate-liquid-1 parallax-float-orbs transition-opacity duration-700 ${
                currentTheme.ambientColors.orb1
              } ${isDark ? 'opacity-70' : 'opacity-60'}`}
              style={{ transform: 'translate3d(0,0,0)' }}
            />
            <div
              className={`absolute top-1/3 -right-24 w-[22rem] h-[22rem] sm:w-[30rem] sm:h-[30rem] rounded-full blur-[38px] sm:blur-[70px] animate-liquid-2 parallax-float-orbs-alt transition-opacity duration-700 ${
                currentTheme.ambientColors.orb2
              } ${isDark ? 'opacity-65' : 'opacity-55'}`}
              style={{ transform: 'translate3d(0,0,0)' }}
            />
            <div
              className={`absolute -bottom-24 left-1/4 w-[20rem] h-[20rem] sm:w-[26rem] sm:h-[26rem] rounded-full blur-[36px] sm:blur-[64px] animate-liquid-3 parallax-float-orbs transition-opacity duration-700 ${
                currentTheme.ambientColors.orb3
              } ${isDark ? 'opacity-60' : 'opacity-50'}`}
              style={{ transform: 'translate3d(0,0,0)' }}
            />
          </>
        )}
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
              userRole={appRole}
              canUseDirectChat={canAccessDirectChat}
              onOpenDirectChat={(mod) => {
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
            />
          </div>

          <div className={activeTab === 'profile' ? 'block animate-tab-enter' : 'hidden'}>
            <ProfileTab
              user={user}
              userRole={appRole}
              isDark={isDark}
              themeId={themeId}
              themeMode={themeMode}
              onEnableAutoTheme={handleEnableAutoTheme}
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
              teamChatAccess={effectiveTeamChatAccess}
              onOpenTeamChatAccess={() => {
                setSuperProfileModalMode('team_chat');
                setIsSuperProfileModalOpen(true);
              }}
              onOpenAdminWorkspace={handleOpenAdmin}
              onOpenUserAdmin={handleOpenUserAdmin}
              onSignOut={() => {
                void handleSignOut();
              }}
              unreadChatCount={unreadChatCount}
              registeredUsersCount={chatUsers.length}
            />
          </div>
        </div>
      </div>

      {/* Profile Edit Modal */}
      {isNameModalOpen && (
        <NameSetupModal
          isOpen={isNameModalOpen}
          currentName={user.name}
          currentAvatar={user.avatarUrl}
          isFirstTime={false}
          isDark={isDark}
          onSave={handleSaveName}
          onClose={() => setIsNameModalOpen(false)}
        />
      )}

      {/* Customizable Liquid Glass Studio Slide-in Drawer (Lazy-loaded on open) */}
      {isGlassDrawerOpen && (
        <Suspense fallback={null}>
          <GlassSettingsDrawer
            isOpen={isGlassDrawerOpen}
            onClose={() => setIsGlassDrawerOpen(false)}
            settings={glassSettings}
            onUpdateSettings={setGlassSettings}
            isDark={isDark}
          />
        </Suspense>
      )}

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

      {/* One-Time Device Super Profile & Listed Admin Chat Verification Modal (Lazy-loaded on open) */}
      {isSuperProfileModalOpen && (
        <Suspense fallback={null}>
          <SuperProfileModal
            isOpen={isSuperProfileModalOpen}
            initialMode={superProfileModalMode}
            ownerConfig={ownerConfig}
            superProfile={superProfile}
            teamChatAccess={effectiveTeamChatAccess}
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
        </Suspense>
      )}
    </div>
  );
}
