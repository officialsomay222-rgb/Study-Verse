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

  // Modules state
  const [modules, setModules] = useState<AppModule[]>(() => {
    const saved = localStorage.getItem('app_modules');
    if (saved) {
      try {
        return JSON.parse(saved);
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
        if (data.ownerConfig) {
          setOwnerConfig(data.ownerConfig);
          localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
        }
        if (data.modules && Array.isArray(data.modules)) {
          setModules(data.modules);
          localStorage.setItem('app_modules', JSON.stringify(data.modules));
        }
      })
      .catch(err => console.error("Failed to fetch live config:", err));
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
            if (data.ownerConfig) {
              setOwnerConfig(data.ownerConfig);
              localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
            }
            if (data.modules && Array.isArray(data.modules)) {
              setModules(data.modules);
              localStorage.setItem('app_modules', JSON.stringify(data.modules));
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
    setOwnerConfig(newConfig);
    localStorage.setItem('app_owner_config', JSON.stringify(newConfig));

    try {
      await fetch('/api/admin/owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerConfig: newConfig,
          pin: newConfig.adminPin || ownerConfig.adminPin || '7777',
        }),
      });
    } catch (err) {
      console.error('Failed to sync owner config to server:', err);
    }

    import('./firebase').then(({ db }) => {
      import('firebase/firestore').then(({ doc, setDoc }) => {
        const configRef = doc(db, 'config', 'global');
        setDoc(configRef, { ownerConfig: newConfig, updatedAt: Date.now() }, { merge: true }).catch(err => {
          console.error('Failed to sync owner config to Firestore:', err);
        });
      });
    });
  };

  const handleSaveModules = async (newModules: AppModule[]) => {
    setModules(newModules);
    localStorage.setItem('app_modules', JSON.stringify(newModules));

    try {
      await fetch('/api/admin/modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modules: newModules,
          pin: ownerConfig.adminPin || '7777',
        }),
      });
    } catch (err) {
      console.error('Failed to sync modules to server:', err);
    }

    import('./firebase').then(({ db }) => {
      import('firebase/firestore').then(({ doc, setDoc }) => {
        const configRef = doc(db, 'config', 'global');
        setDoc(configRef, { modules: newModules, updatedAt: Date.now() }, { merge: true }).catch(err => {
          console.error('Failed to sync modules to Firestore:', err);
        });
      });
    });
  };

  const handleResetDefaults = async () => {
    if (confirm('Are you sure you want to reset modules and owner settings to default for ALL users?')) {
      try {
        const res = await fetch('/api/admin/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: ownerConfig.adminPin || '7777' }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setModules(data.modules);
          setOwnerConfig(data.ownerConfig);
          localStorage.setItem('app_modules', JSON.stringify(data.modules));
          localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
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
          setDoc(configRef, { modules: INITIAL_MODULES, ownerConfig: DEFAULT_OWNER, updatedAt: Date.now() }).catch(err => {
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

  if (!isConfigLoaded) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${isDark ? 'bg-[#090C15] text-white' : 'bg-gray-50 text-gray-900'}`}>
        <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin"></div>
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
    <div className={`min-h-screen font-sans pb-28 transition-colors duration-300 selection:bg-indigo-500/30 ${
      isDark ? 'bg-[#090C15] text-white' : 'bg-gray-50 text-gray-900'
    }`}>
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

      {/* Name Setup / Edit Modal */}
      <NameSetupModal
        isOpen={isNameModalOpen}
        currentName={user.name}
        currentAvatar={user.avatarUrl}
        isFirstTime={user.isFirstTime}
        onSave={handleSaveName}
        onClose={() => setIsNameModalOpen(false)}
      />

      {/* Bottom Navigation Bar */}
      <div 
        className={`fixed left-1/2 -translate-x-1/2 w-[95%] sm:w-[90%] max-w-sm rounded-[2rem] p-2 flex items-center justify-around z-40 shadow-2xl border backdrop-blur-xl transition-all ${
          activeAIModule ? 'translate-y-24 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        }
        dark:bg-[#111623]/90 dark:border-[#1C2235]
        bg-white/90 border-gray-100`}
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 24px) + 6px)' }}
      >
        <button 
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 transition-all active:scale-90 ${
            activeTab === 'home' ? 'text-[#7B85FE]' : 'text-gray-500 hover:text-gray-400'
          }`}
        >
          <div className="relative">
            <Home size={22} strokeWidth={activeTab === 'home' ? 2.5 : 2} className={activeTab === 'home' ? 'drop-shadow-lg' : ''} />
            {activeTab === 'home' && <div className="absolute -inset-2 bg-indigo-500/20 rounded-full -z-10 blur-[4px]"></div>}
          </div>
          <span className={`text-[10px] font-bold tracking-wider ${activeTab === 'home' ? 'opacity-100' : 'opacity-70'}`}>HOME</span>
        </button>

        <button 
          onClick={() => setActiveTab('owner')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 transition-all active:scale-90 ${
            activeTab === 'owner' ? 'text-[#7B85FE]' : 'text-gray-500 hover:text-gray-400'
          }`}
        >
          <div className="relative flex items-center justify-center w-7 h-7 rounded-full shadow-inner">
            <ImageWithFallback 
              src={ownerConfig.avatarUrl}
              alt={ownerConfig.name}
              fallbackText={ownerConfig.name}
              className={`w-full h-full rounded-full object-cover transition-all ${
                activeTab === 'owner' ? 'border-2 border-[#7B85FE] shadow-lg shadow-indigo-500/40' : 'opacity-70 grayscale'
              }`}
              containerClassName="w-full h-full rounded-full"
            />
            {activeTab === 'owner' && <div className="absolute -inset-3 bg-indigo-500/20 rounded-full -z-10 blur-[4px]"></div>}
          </div>
          <span className={`text-[10px] font-bold tracking-wider ${activeTab === 'owner' ? 'opacity-100' : 'opacity-70'}`}>OWNER</span>
        </button>

        <button 
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 transition-all active:scale-90 ${
            activeTab === 'profile' ? 'text-[#7B85FE]' : 'text-gray-500 hover:text-gray-400'
          }`}
        >
          <div className="relative">
            <UserIcon size={22} strokeWidth={activeTab === 'profile' ? 2.5 : 2} className={activeTab === 'profile' ? 'drop-shadow-lg' : ''} />
            {activeTab === 'profile' && <div className="absolute -inset-2 bg-indigo-500/20 rounded-full -z-10 blur-[4px]"></div>}
          </div>
          <span className={`text-[10px] font-bold tracking-wider ${activeTab === 'profile' ? 'opacity-100' : 'opacity-70'}`}>PROFILE</span>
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
