import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Home, User as UserIcon, X, ExternalLink, RefreshCw } from 'lucide-react';
import { AppModule, OwnerConfig, UserConfig, ThemeId, GlassSettings, DEFAULT_GLASS_SETTINGS } from './types';
import { INITIAL_MODULES, DEFAULT_OWNER, DEFAULT_USER } from './data';
import { THEME_OPTIONS } from './themes';
import { Header } from './components/Header';
import { HomeTab } from './components/HomeTab';
import { OwnerTab } from './components/OwnerTab';
import { ProfileTab } from './components/ProfileTab';
import { AdminPanel } from './components/AdminPanel';
import { NameSetupModal } from './components/NameSetupModal';
import { ImageWithFallback } from './components/ImageWithFallback';
import { AIChat } from './components/AIChat';
import { LiquidCapsuleNavbar } from './components/LiquidCapsuleNavbar';
import { GlassSettingsDrawer } from './components/GlassSettingsDrawer';
import { YouTubeTopBar } from './components/YouTubeTopBar';
import { AppSkeletonLoader } from './components/AppSkeletonLoader';
import { subscribeToGlobalConfig, saveGlobalConfigToFirestore } from './firebase';
import { releaseGpuLayers, activateGpuLayers } from './utils/gpuLayerManager';
import { hasLanded, markLanded, preloadAndCacheImage, setDoomLoadingActive, purgeHeavyCache } from './utils/dynamicCache';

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

  // Active tab state
  const [activeTab, setActiveTab] = useState<'home' | 'owner' | 'profile'>('home');
  const [activeAIModule, setActiveAIModule] = useState<AppModule | null>(null);
  const [isPageLoading, setIsPageLoading] = useState<boolean>(false);
  const [isDockPressed, setIsDockPressed] = useState<boolean>(false);

  // Glass & Blur customization state (Ultra-Lite Low-End Mode is DEFAULT for maximum speed)
  const [glassSettings, setGlassSettings] = useState<GlassSettings>(() => {
    const saved = localStorage.getItem('app_glass_settings_v2');
    if (saved) {
      try {
        return { ...DEFAULT_GLASS_SETTINGS, ...JSON.parse(saved) };
      } catch (e) {
        console.error('Error parsing glass settings', e);
      }
    }
    return DEFAULT_GLASS_SETTINGS;
  });

  const [isGlassDrawerOpen, setIsGlassDrawerOpen] = useState<boolean>(false);

  // Apply glass settings to root CSS variables for dynamic live rendering across all components
  useEffect(() => {
    localStorage.setItem('app_glass_settings_v2', JSON.stringify(glassSettings));
    const root = document.documentElement;
    root.style.setProperty('--glass-blur', `${glassSettings.blur}px`);
    root.style.setProperty('--glass-dock-blur', `${Math.max(glassSettings.blur, 4)}px`);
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

  // Floating 3D Parallax Controller (Tracks mouse position & device orientation tilt)
  useEffect(() => {
    // If low-end mode is on, bypass parallax completely for 60fps responsiveness and clean up GPU layers
    if (glassSettings.lowEndPerformanceMode) {
      const root = document.documentElement;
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
    let isTracking = true;
    let isMoving = false;
    let idleTimer: NodeJS.Timeout | null = null;

    const root = document.documentElement;

    const updateParallax = () => {
      if (!isTracking) return;
      currentX += (targetX - currentX) * 0.085;
      currentY += (targetY - currentY) * 0.085;

      root.style.setProperty('--tilt-x', currentX.toFixed(4));
      root.style.setProperty('--tilt-y', currentY.toFixed(4));

      rafId = requestAnimationFrame(updateParallax);
    };

    rafId = requestAnimationFrame(updateParallax);

    // Activates GPU layers on motion, releases when motion settles
    const triggerMotion = () => {
      if (!isMoving) {
        isMoving = true;
        activateGpuLayers();
      }
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        isMoving = false;
        releaseGpuLayers();
      }, 1200);
    };

    // Mouse Move (Desktop & Laptop pointer)
    const handlePointerMove = (e: MouseEvent | PointerEvent) => {
      const halfWidth = window.innerWidth / 2;
      const halfHeight = window.innerHeight / 2;
      targetX = Math.max(-1, Math.min(1, (e.clientX - halfWidth) / halfWidth));
      targetY = Math.max(-1, Math.min(1, (e.clientY - halfHeight) / halfHeight));
      triggerMotion();
    };

    // Device Orientation Tilt (Mobile Gyroscope)
    const handleDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma !== null && e.beta !== null) {
        targetX = Math.max(-1, Math.min(1, e.gamma / 30));
        targetY = Math.max(-1, Math.min(1, (e.beta - 35) / 30));
        triggerMotion();
      }
    };

    // Touch Move (Fallback on mobile touch drags)
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        const halfWidth = window.innerWidth / 2;
        const halfHeight = window.innerHeight / 2;
        targetX = Math.max(-1, Math.min(1, (touch.clientX - halfWidth) / halfWidth));
        targetY = Math.max(-1, Math.min(1, (touch.clientY - halfHeight) / halfHeight));
        triggerMotion();
      }
    };

    const handlePointerLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('mouseleave', handlePointerLeave, { passive: true });

    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
    }

    // Critical: Clean up GPU layers on unmount or mode switch to eliminate memory leaks on budget phones
    return () => {
      isTracking = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (idleTimer) clearTimeout(idleTimer);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      releaseGpuLayers();
    };
  }, [glassSettings.lowEndPerformanceMode]);

  // Dynamic Landed Tabs Cache: once landed, a tab never unmounts or shows skeleton again!
  const [landedTabs, setLandedTabs] = useState<Set<string>>(() => {
    const initial = new Set<string>(['home']);
    if (hasLanded('owner')) initial.add('owner');
    if (hasLanded('profile')) initial.add('profile');
    return initial;
  });

  const handleTabChange = (newTab: 'home' | 'owner' | 'profile') => {
    if (newTab === activeTab) return;
    setActiveTab(newTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (!landedTabs.has(newTab)) {
      markLanded(newTab);
      setLandedTabs(prev => new Set(prev).add(newTab));
      setIsPageLoading(true);
      const timer = setTimeout(() => {
        setIsPageLoading(false);
      }, 140);
      return () => clearTimeout(timer);
    } else {
      // Already landed in dynamic cache: 0ms instant transition, zero reload!
      setIsPageLoading(false);
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  // Route / Admin state
  const [isAdminView, setIsAdminView] = useState<boolean>(() => {
    const path = window.location.pathname;
    const hash = window.location.hash;
    return path.endsWith('/admin') || path === '/admin' || hash === '#admin' || hash === '#/admin';
  });

  // User state
  const [user, setUser] = useState<UserConfig>(() => {
    const saved = localStorage.getItem('app_user_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Error parsing user config', e);
      }
    }
    return DEFAULT_USER;
  });

  // Owner state
  const [ownerConfig, setOwnerConfig] = useState<OwnerConfig>(() => {
    const saved = localStorage.getItem('app_owner_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Error parsing owner config', e);
      }
    }
    return DEFAULT_OWNER;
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
          return parsed;
        }
      } catch (e) {
        console.error('Error parsing modules', e);
      }
    }
    return INITIAL_MODULES;
  });

  // Fetch global config from Firestore on mount for live multi-user sync (Primary source of truth)
  useEffect(() => {
    const unsubscribe = subscribeToGlobalConfig(
      (data) => {
        if (!data) return;
        const incomingTime = data.updatedAt || 0;
        // Accept incoming Firestore data if newer or if this is our initial Firestore hydration
        if (!hasFirestoreSyncedRef.current || incomingTime >= lastUpdatedAtRef.current || lastUpdatedAtRef.current === 0) {
          hasFirestoreSyncedRef.current = true;
          if (data.ownerConfig) {
            setOwnerConfig(data.ownerConfig);
            try {
              localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
            } catch (e) {
              console.warn('localStorage error', e);
            }
          }
          if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
            setModules(data.modules);
            try {
              localStorage.setItem('app_modules', JSON.stringify(data.modules));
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

  // Sync with Backend API to get live configuration on mount (Secondary fallback)
  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data => {
        const incomingTime = data.updatedAt || 0;
        // Only accept if Firestore hasn't synced yet AND incomingTime is actually newer
        if (!hasFirestoreSyncedRef.current && incomingTime > 0 && incomingTime > lastUpdatedAtRef.current) {
          if (data.ownerConfig) {
            setOwnerConfig(data.ownerConfig);
            try {
              localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
            } catch {}
          }
          if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
            setModules(data.modules);
            try {
              localStorage.setItem('app_modules', JSON.stringify(data.modules));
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
      .catch(err => {
        console.warn("Failed to fetch live config from server:", err);
        setIsConfigLoaded(true);
      });
  }, []);

  // Name setup modal state
  const [isNameModalOpen, setIsNameModalOpen] = useState<boolean>(user.isFirstTime || !user.name);

  // Save changes to localStorage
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
    setUser({
      name: newName,
      avatarUrl: newAvatarUrl,
      isFirstTime: false,
    });
    setIsNameModalOpen(false);
  };

  const handleSaveOwnerConfig = async (newConfig: OwnerConfig) => {
    const timestamp = Date.now();
    setOwnerConfig(newConfig);
    lastUpdatedAtRef.current = timestamp;
    setLastUpdatedAt(timestamp);

    try {
      localStorage.setItem('app_owner_config', JSON.stringify(newConfig));
      localStorage.setItem('app_config_timestamp', String(timestamp));
    } catch (e) {
      console.warn('localStorage error', e);
    }

    // 1. Sync to Cloud Firestore
    saveGlobalConfigToFirestore(newConfig, modules, timestamp).catch(err => {
      console.error('Failed to sync owner config to Firestore:', err);
    });

    // 2. Sync to Server backend
    try {
      await fetch('/api/admin/owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerConfig: newConfig,
          pin: newConfig.adminPin || ownerConfig.adminPin || '7777',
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

    // 2. Sync to Server backend store.json
    try {
      await fetch('/api/admin/modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modules: newModules,
          pin: ownerConfig.adminPin || '7777',
          updatedAt: timestamp,
        }),
      });
    } catch (err) {
      console.error('Failed to sync modules to server:', err);
    }
  };

  const handleResetDefaults = async () => {
    if (confirm('Are you sure you want to reset modules and owner settings to default for ALL users?')) {
      const timestamp = Date.now();
      try {
        const res = await fetch('/api/admin/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: ownerConfig.adminPin || '7777', updatedAt: timestamp }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setModules(data.modules);
          setOwnerConfig(data.ownerConfig);
          setLastUpdatedAt(timestamp);
          localStorage.setItem('app_modules', JSON.stringify(data.modules));
          localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
          localStorage.setItem('app_config_timestamp', String(timestamp));
        } else {
          setModules(INITIAL_MODULES);
          setOwnerConfig(DEFAULT_OWNER);
        }
      } catch {
        setModules(INITIAL_MODULES);
        setOwnerConfig(DEFAULT_OWNER);
      }

      saveGlobalConfigToFirestore(DEFAULT_OWNER, INITIAL_MODULES, timestamp).catch(err => {
        console.error('Failed to reset config in Firestore:', err);
      });
    }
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
        onSaveModules={handleSaveModules}
        onSaveOwnerConfig={handleSaveOwnerConfig}
        onResetDefaults={handleResetDefaults}
        onClose={handleCloseAdmin}
        isDark={isDark}
      />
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
      {/* Ambient Liquid Glass Floating Fluid Orbs - Stripped from DOM under Low-End Phone Mode (Doomloading) */}
      {!glassSettings.lowEndPerformanceMode && (
        <div className="fixed inset-0 overflow-hidden pointer-events-none z-0 transform-gpu" aria-hidden="true">
          {/* Liquid Orb 1 */}
          <div 
            className={`absolute -top-32 -left-28 w-[24rem] h-[24rem] sm:w-[28rem] sm:h-[28rem] rounded-full blur-[60px] sm:blur-[80px] animate-liquid-1 parallax-float-orbs transition-all duration-1000 ${
              currentTheme.ambientColors.orb1
            } ${isDark ? 'opacity-70' : 'opacity-60'}`}
            style={{ willChange: 'transform', transform: 'translateZ(0)' }}
          />
          {/* Liquid Orb 2 */}
          <div 
            className={`absolute top-1/3 -right-24 w-[24rem] h-[24rem] sm:w-[30rem] sm:h-[30rem] rounded-full blur-[60px] sm:blur-[85px] animate-liquid-2 parallax-float-orbs-alt transition-all duration-1000 ${
              currentTheme.ambientColors.orb2
            } ${isDark ? 'opacity-65' : 'opacity-55'}`}
            style={{ willChange: 'transform', transform: 'translateZ(0)' }}
          />
          {/* Liquid Orb 3 */}
          <div 
            className={`absolute -bottom-24 left-1/4 w-[22rem] h-[22rem] sm:w-[26rem] sm:h-[26rem] rounded-full blur-[55px] sm:blur-[75px] animate-liquid-3 parallax-float-orbs transition-all duration-1000 ${
              currentTheme.ambientColors.orb3
            } ${isDark ? 'opacity-60' : 'opacity-50'}`}
            style={{ willChange: 'transform', transform: 'translateZ(0)' }}
          />
        </div>
      )}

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

        {/* Main Tab Views with Cohesive Whole Part Skeleton Loading & 3D Parallax */}
        <div
          className={`parallax-stage transition-transform duration-300 ease-out origin-center transform-gpu ${
            isDockPressed ? 'scale-[0.992]' : 'scale-100'
          }`}
        >
          {isPageLoading && !landedTabs.has(activeTab) ? (
            <AppSkeletonLoader isDark={isDark} type={activeTab} />
          ) : (
            <>
              {landedTabs.has('home') && (
                <div style={{ display: activeTab === 'home' ? 'block' : 'none' }}>
                  <HomeTab
                    modules={modules}
                    ownerConfig={ownerConfig}
                    isDark={isDark}
                    themeId={themeId}
                    isUltraLite={Boolean(glassSettings.lowEndPerformanceMode)}
                    onOpenAIChat={(mod) => setActiveAIModule(mod)}
                  />
                </div>
              )}

              {landedTabs.has('owner') && (
                <div style={{ display: activeTab === 'owner' ? 'block' : 'none' }}>
                  <OwnerTab
                    ownerConfig={ownerConfig}
                    isDark={isDark}
                    themeId={themeId}
                  />
                </div>
              )}

              {landedTabs.has('profile') && (
                <div style={{ display: activeTab === 'profile' ? 'block' : 'none' }}>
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
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Name Setup / Edit Modal */}
      <NameSetupModal
        isOpen={isNameModalOpen}
        currentName={user.name}
        currentAvatar={user.avatarUrl}
        isFirstTime={user.isFirstTime}
        onSave={handleSaveName}
        onClose={() => setIsNameModalOpen(false)}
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
        isHidden={!!activeAIModule}
        glassSettings={glassSettings}
        onPressChange={setIsDockPressed}
      />

      {/* AI Chat Overlay */}
      {activeAIModule && (
        <AIChat
          module={activeAIModule}
          isDark={isDark}
          onClose={() => setActiveAIModule(null)}
          userAvatar={user.avatarUrl}
          userName={user.name}
          ownerAvatar={ownerConfig.avatarUrl}
        />
      )}
    </div>
  );
}
