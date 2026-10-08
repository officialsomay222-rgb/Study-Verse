import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Home, User as UserIcon, X, ExternalLink, RefreshCw } from 'lucide-react';
import { AppModule, OwnerConfig, UserConfig } from './types';
import { INITIAL_MODULES, DEFAULT_OWNER, DEFAULT_USER } from './data';
import { Header } from './components/Header';
import { HomeTab } from './components/HomeTab';
import { OwnerTab } from './components/OwnerTab';
import { ProfileTab } from './components/ProfileTab';
import { AdminPanel } from './components/AdminPanel';
import { NameSetupModal } from './components/NameSetupModal';
import { ImageWithFallback } from './components/ImageWithFallback';
import { AIChat } from './components/AIChat';

export default function App() {
  // Theme state
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('app_theme');
    return saved !== null ? JSON.parse(saved) : true;
  });

  // Active tab state
  const [activeTab, setActiveTab] = useState<'home' | 'owner' | 'profile'>('home');
  const [activeAIModule, setActiveAIModule] = useState<AppModule | null>(null);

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

  // Sync with Backend API to get live configuration on mount
  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data => {
        const incomingTime = data.updatedAt || 0;
        // Timestamp arbitration: only apply if incoming is newer or equal
        if (incomingTime >= lastUpdatedAt || lastUpdatedAt === 0) {
          if (data.ownerConfig) {
            setOwnerConfig(data.ownerConfig);
            localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
          }
          if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
            setModules(data.modules);
            localStorage.setItem('app_modules', JSON.stringify(data.modules));
          }
          if (incomingTime > 0) {
            setLastUpdatedAt(incomingTime);
            localStorage.setItem('app_config_timestamp', String(incomingTime));
          }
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
    localStorage.setItem('app_theme', JSON.stringify(isDark));
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    localStorage.setItem('app_user_config', JSON.stringify(user));
  }, [user]);

  useEffect(() => {
    localStorage.setItem('app_owner_config', JSON.stringify(ownerConfig));
  }, [ownerConfig]);

  useEffect(() => {
    localStorage.setItem('app_modules', JSON.stringify(modules));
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

  // Fetch global config from Firestore on mount for live multi-user sync
  useEffect(() => {
    let unsubscribe = () => {};
    import('./firebase').then(({ db }) => {
      import('firebase/firestore').then(({ doc, onSnapshot, setDoc }) => {
        const configRef = doc(db, 'config', 'global');
        unsubscribe = onSnapshot(configRef, (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const incomingTime = data.updatedAt || 0;
            if (incomingTime >= lastUpdatedAt || lastUpdatedAt === 0) {
              if (data.ownerConfig) {
                setOwnerConfig(data.ownerConfig);
                localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
              }
              if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
                setModules(data.modules);
                localStorage.setItem('app_modules', JSON.stringify(data.modules));
              }
              if (incomingTime > 0) {
                setLastUpdatedAt(incomingTime);
                localStorage.setItem('app_config_timestamp', String(incomingTime));
              }
            }
            setIsConfigLoaded(true);
          } else {
            // Seed initial data if it doesn't exist
            setDoc(configRef, {
              ownerConfig: DEFAULT_OWNER,
              modules: INITIAL_MODULES,
              updatedAt: Date.now()
            }).then(() => setIsConfigLoaded(true))
              .catch(err => {
                console.error("Failed to seed config", err);
                setIsConfigLoaded(true);
              });
          }
        }, (err) => {
          console.warn('Could not listen to remote global config:', err);
          setIsConfigLoaded(true);
        });
      });
    });

    return () => unsubscribe();
  }, []);

  const handleSaveOwnerConfig = async (newConfig: OwnerConfig) => {
    const timestamp = Date.now();
    setOwnerConfig(newConfig);
    setLastUpdatedAt(timestamp);
    localStorage.setItem('app_owner_config', JSON.stringify(newConfig));
    localStorage.setItem('app_config_timestamp', String(timestamp));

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

    import('./firebase').then(({ db }) => {
      import('firebase/firestore').then(({ doc, setDoc }) => {
        const configRef = doc(db, 'config', 'global');
        setDoc(configRef, { ownerConfig: newConfig, updatedAt: timestamp }, { merge: true }).catch(err => {
          console.error('Failed to sync owner config to Firestore:', err);
        });
      });
    });
  };

  const handleSaveModules = async (newModules: AppModule[]) => {
    const timestamp = Date.now();
    setModules(newModules);
    setLastUpdatedAt(timestamp);
    localStorage.setItem('app_modules', JSON.stringify(newModules));
    localStorage.setItem('app_config_timestamp', String(timestamp));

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

    import('./firebase').then(({ db }) => {
      import('firebase/firestore').then(({ doc, setDoc }) => {
        const configRef = doc(db, 'config', 'global');
        setDoc(configRef, { modules: newModules, updatedAt: timestamp }, { merge: true }).catch(err => {
          console.error('Failed to sync modules to Firestore:', err);
        });
      });
    });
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
      } catch (err) {
        setModules(INITIAL_MODULES);
        setOwnerConfig(DEFAULT_OWNER);
      }

      import('./firebase').then(({ db }) => {
        import('firebase/firestore').then(({ doc, setDoc }) => {
          const configRef = doc(db, 'config', 'global');
          setDoc(configRef, { modules: INITIAL_MODULES, ownerConfig: DEFAULT_OWNER, updatedAt: timestamp }).catch(err => {
            console.error('Failed to reset config in Firestore:', err);
          });
        });
      });
    }
  };

  const toggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    if (!document.startViewTransition) {
      setIsDark(!isDark);
      return;
    }

    const transition = document.startViewTransition(() => {
      setIsDark((prev) => !prev);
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

  return (
    <div className={`min-h-screen font-sans pb-28 relative overflow-x-hidden transition-colors duration-500 selection:bg-indigo-500/30 ${
      isDark ? 'bg-[#070913] text-white' : 'bg-[#F3F6FD] text-gray-900'
    }`}>
      {/* Ambient Liquid Glass Floating Fluid Orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
        {/* Liquid Orb 1 - Deep Indigo / Cyan */}
        <div className={`absolute -top-32 -left-28 w-[28rem] h-[28rem] rounded-full blur-[120px] animate-liquid-1 transition-opacity duration-1000 ${
          isDark ? 'bg-indigo-600/25 opacity-80' : 'bg-indigo-300/40 opacity-70'
        }`} />
        {/* Liquid Orb 2 - Purple / Magenta */}
        <div className={`absolute top-1/3 -right-28 w-[30rem] h-[30rem] rounded-full blur-[130px] animate-liquid-2 transition-opacity duration-1000 ${
          isDark ? 'bg-purple-600/20 opacity-75' : 'bg-purple-300/35 opacity-65'
        }`} />
        {/* Liquid Orb 3 - Cyan / Emerald Sheen */}
        <div className={`absolute -bottom-24 left-1/4 w-[26rem] h-[26rem] rounded-full blur-[110px] animate-liquid-3 transition-opacity duration-1000 ${
          isDark ? 'bg-cyan-500/18 opacity-70' : 'bg-cyan-200/45 opacity-60'
        }`} />
      </div>

      <div className="relative z-10">
        {/* Header */}
        <Header
          user={user}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onOpenNameModal={() => setIsNameModalOpen(true)}
        />

        {/* Main Tab Views */}
        {activeTab === 'home' && (
          <HomeTab
            modules={modules}
            ownerConfig={ownerConfig}
            isDark={isDark}
            onOpenAIChat={(mod) => setActiveAIModule(mod)}
          />
        )}

        {activeTab === 'owner' && (
          <OwnerTab
            ownerConfig={ownerConfig}
            isDark={isDark}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            user={user}
            isDark={isDark}
            onOpenNameModal={() => setIsNameModalOpen(true)}
          />
        )}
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

      {/* Liquid Glass Bottom Navigation Bar */}
      <div 
        className={`fixed left-1/2 -translate-x-1/2 w-[95%] sm:w-[90%] max-w-sm rounded-[2.25rem] p-2 flex items-center justify-around z-40 liquid-glass-dock liquid-specular-rim transition-all duration-300 ${
          activeAIModule ? 'translate-y-28 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        } ${
          isDark
            ? 'bg-[#0B101E]/75 border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.18)]'
            : 'bg-white/75 border border-white/80 shadow-[0_20px_40px_rgba(99,102,241,0.12),inset_0_1px_2px_rgba(255,255,255,0.9)]'
        }`}
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 24px) + 6px)' }}
      >
        <button 
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl transition-all duration-300 active:scale-95 relative ${
            activeTab === 'home' 
              ? isDark ? 'text-indigo-300' : 'text-indigo-600'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          {activeTab === 'home' && (
            <div className={`absolute inset-0 rounded-2xl -z-10 liquid-glass-surface ${
              isDark ? 'bg-indigo-500/15 border border-indigo-400/20' : 'bg-indigo-50/80 border border-indigo-200/50'
            }`} />
          )}
          <div className="relative">
            <Home size={22} strokeWidth={activeTab === 'home' ? 2.5 : 2} className={activeTab === 'home' ? 'drop-shadow-[0_2px_8px_rgba(99,102,241,0.5)]' : ''} />
          </div>
          <span className={`text-[10px] font-extrabold tracking-wider ${activeTab === 'home' ? 'opacity-100' : 'opacity-70'}`}>HOME</span>
        </button>

        <button 
          onClick={() => setActiveTab('owner')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl transition-all duration-300 active:scale-95 relative ${
            activeTab === 'owner' 
              ? isDark ? 'text-indigo-300' : 'text-indigo-600'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          {activeTab === 'owner' && (
            <div className={`absolute inset-0 rounded-2xl -z-10 liquid-glass-surface ${
              isDark ? 'bg-indigo-500/15 border border-indigo-400/20' : 'bg-indigo-50/80 border border-indigo-200/50'
            }`} />
          )}
          <div className="relative flex items-center justify-center w-7 h-7 rounded-full shadow-inner">
            <ImageWithFallback 
              src={ownerConfig.avatarUrl}
              alt={ownerConfig.name}
              fallbackText={ownerConfig.name}
              className={`w-full h-full rounded-full object-cover transition-all ${
                activeTab === 'owner' 
                  ? 'border-2 border-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.6)]' 
                  : 'opacity-70 grayscale'
              }`}
              containerClassName="w-full h-full rounded-full"
            />
          </div>
          <span className={`text-[10px] font-extrabold tracking-wider ${activeTab === 'owner' ? 'opacity-100' : 'opacity-70'}`}>OWNER</span>
        </button>

        <button 
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl transition-all duration-300 active:scale-95 relative ${
            activeTab === 'profile' 
              ? isDark ? 'text-indigo-300' : 'text-indigo-600'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          {activeTab === 'profile' && (
            <div className={`absolute inset-0 rounded-2xl -z-10 liquid-glass-surface ${
              isDark ? 'bg-indigo-500/15 border border-indigo-400/20' : 'bg-indigo-50/80 border border-indigo-200/50'
            }`} />
          )}
          <div className="relative">
            <UserIcon size={22} strokeWidth={activeTab === 'profile' ? 2.5 : 2} className={activeTab === 'profile' ? 'drop-shadow-[0_2px_8px_rgba(99,102,241,0.5)]' : ''} />
          </div>
          <span className={`text-[10px] font-extrabold tracking-wider ${activeTab === 'profile' ? 'opacity-100' : 'opacity-70'}`}>PROFILE</span>
        </button>
      </div>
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
