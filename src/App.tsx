import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Menu, X, Moon, Sun, Settings, Check,
  BookOpen, Library, GraduationCap, FlaskConical,
  UserCheck, Map, ChevronRight, User, Bell, Shield, LogOut,
  Palette
} from 'lucide-react';

const THEMES = [
  { id: 'aurora', name: 'Aurora (Default)', bg: 'from-emerald-400 via-cyan-500 to-indigo-600 dark:from-emerald-950 dark:via-cyan-950 dark:to-indigo-950' },
  { id: 'sunset', name: 'Sunset', bg: 'from-rose-400 via-fuchsia-500 to-indigo-600 dark:from-rose-950 dark:via-fuchsia-950 dark:to-indigo-950' },
  { id: 'midnight', name: 'Midnight', bg: 'from-slate-700 via-indigo-800 to-slate-900 dark:from-slate-950 dark:via-indigo-950 dark:to-black' },
];

const VerifiedTick = () => (
  <div className="relative flex items-center justify-center w-7 h-7 ml-2">
    {/* Shining effect */}
    <motion.div
      animate={{ opacity: [0.3, 0.8, 0.3], scale: [1, 1.2, 1] }}
      transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
      className="absolute inset-1 bg-yellow-400 rounded-full blur-[6px]"
    />
    
    {/* Rotating star/badge shape with original edges */}
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
      className="absolute inset-0 text-yellow-500 drop-shadow-md"
    >
      <svg viewBox="0 0 24 24" className="w-full h-full fill-current">
        <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.918-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.337 2.25c-.416-.165-.866-.25-1.336-.25-2.21 0-3.918 1.79-3.918 4 0 .495.084.965.238 1.4-1.273.65-2.148 2.02-2.148 3.6 0 1.46.74 2.746 1.867 3.45-.093.353-.146.73-.146 1.12 0 2.21 1.71 4 3.918 4 .47 0 .92-.084 1.336-.25C9.182 21.585 10.49 22.5 12 22.5s2.816-.917 3.337-2.25c.416.165.866.25 1.336.25 2.21 0 3.918-1.79 3.918-4 0-.39-.053-.767-.146-1.12 1.127-.704 1.867-1.99 1.867-3.45z"/>
      </svg>
    </motion.div>
    
    {/* Static tick inside */}
    <Check className="w-4 h-4 text-zinc-900 relative z-10 stroke-[4]" />
  </div>
);

const APPS = [
  { id: 1, name: "Pw", icon: BookOpen, desc: "Primary access portal", url: "https://pwthor.live/study/batches" },
  { id: 2, name: "Pw 2", icon: Library, desc: "Optional secondary portal", optional: true, url: "https://deltastudy.site/study-v2/batches" },
  { id: 3, name: "Next Topper", icon: GraduationCap, desc: "Advanced learning resources", url: "https://pwthor.live/study/batches" },
  { id: 4, name: "Science and fun", icon: FlaskConical, desc: "Interactive experiments", url: "https://pwthor.live/study/batches" },
  { id: 5, name: "Master shaab", icon: UserCheck, desc: "Expert guidance", url: "https://pwthor.live/study/batches" },
  { id: 6, name: "Selecting way", icon: Map, desc: "Pathfinder utilities", url: "https://pwthor.live/study/batches" },
];

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState(THEMES[0]);

  const toggleTheme = () => {
    setIsDark(!isDark);
  };

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  return (
    <div className={`min-h-screen bg-gradient-to-br ${activeTheme.bg} transition-colors duration-500 font-sans selection:bg-yellow-500/30 text-white`}>
      {/* Top Header */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-start justify-between p-6 pointer-events-none">
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="pointer-events-auto p-3 rounded-full bg-white/20 dark:bg-black/30 backdrop-blur-xl border border-white/30 dark:border-white/10 text-white hover:bg-white/30 dark:hover:bg-black/40 shadow-lg transition-all"
        >
          <Menu size={20} />
        </button>

        <button
          onClick={toggleTheme}
          className="pointer-events-auto p-3 rounded-full bg-white/20 dark:bg-black/30 backdrop-blur-xl border border-white/30 dark:border-white/10 text-white hover:bg-white/30 dark:hover:bg-black/40 shadow-lg transition-all"
        >
          {isDark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="pt-24 min-h-screen flex flex-col">
        {/* Profile Section */}
        <div className="relative flex flex-col items-center justify-center mt-8 mb-16">
          <div className="relative w-36 h-36 flex items-center justify-center">
            {/* Animated Ring Holders */}
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 rounded-full border-[2px] border-transparent border-t-yellow-500 border-r-yellow-500/50 opacity-80 transform-gpu"
            />
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
              className="absolute inset-2 rounded-full border-[2px] border-transparent border-b-yellow-300 border-l-yellow-300/30 opacity-60 transform-gpu"
            />
            
            {/* Avatar Image Placeholder */}
            <div className="w-28 h-28 rounded-full flex items-center justify-center overflow-hidden z-10 shadow-xl border-2 border-white/40 dark:border-white/20 transform-gpu bg-black">
              <img 
                src="https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg" 
                alt="Profile" 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>

          {/* Name & Animated Golden Tick */}
          <div className="mt-8 relative flex flex-col items-center">
            <motion.div 
              animate={{ 
                y: [0, -4, 0],
                borderRadius: ["32px", "24px 40px 24px 40px", "40px 24px 40px 24px", "32px"]
              }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              className="flex items-center gap-2 bg-white/20 dark:bg-black/30 backdrop-blur-xl px-6 py-2.5 border border-white/30 dark:border-white/10 shadow-xl transform-gpu"
            >
              <span className="text-xl font-bold tracking-tight text-white drop-shadow-md">
                Owner_Official
              </span>
              <VerifiedTick />
            </motion.div>
          </div>
        </div>

        {/* Apps Grid */}
        <div className="w-full max-w-5xl mx-auto px-4 md:px-6 pb-24 flex-1">
          <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {APPS.map((app, index) => (
              <motion.a
                href={app.url}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1, duration: 0.5, ease: "easeOut" }}
                key={app.id}
                className="group relative block bg-white/10 dark:bg-black/20 p-5 md:p-7 rounded-[1.5rem] md:rounded-[2rem] border border-white/20 dark:border-white/10 shadow-xl hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-500 cursor-pointer overflow-hidden backdrop-blur-xl no-underline"
              >
                {/* Premium glowing hover gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-br from-white/0 via-transparent to-white/0 group-hover:from-white/10 group-hover:to-transparent transition-all duration-500" />
                <div className="absolute -inset-[100%] bg-gradient-to-r from-transparent via-white/30 dark:via-white/10 to-transparent opacity-0 group-hover:opacity-100 group-hover:animate-[shimmer_2s_infinite] rotate-45 transition-opacity" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="p-3 bg-white/20 dark:bg-white/10 rounded-xl md:rounded-2xl group-hover:scale-110 group-hover:bg-yellow-500 text-white shadow-lg transition-all duration-300">
                    <app.icon className="w-5 h-5 md:w-6 md:h-6" />
                  </div>
                  {app.optional && (
                    <span className="px-2 py-1 text-[10px] md:text-xs font-semibold bg-white/10 text-white/80 rounded-full border border-white/20 whitespace-nowrap">
                      Optional
                    </span>
                  )}
                </div>

                <div className="relative z-10 mt-4 md:mt-6">
                  <h3 className="text-base md:text-lg font-bold text-white group-hover:text-yellow-300 transition-colors line-clamp-1 drop-shadow-md">
                    {app.name}
                  </h3>
                  <p className="text-xs md:text-sm text-white/70 mt-1 md:mt-2 leading-relaxed line-clamp-2">
                    {app.desc}
                  </p>
                </div>

                <div className="relative z-10 mt-6 md:mt-8 flex items-center text-xs md:text-sm font-bold text-white opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0 transition-all duration-300 drop-shadow-md">
                  <span className="hidden sm:inline">Open Application</span>
                  <span className="sm:hidden">Open</span>
                  <ChevronRight className="w-3 h-3 md:w-4 md:h-4 ml-1" />
                </div>
              </motion.a>
            ))}
          </div>
        </div>
      </main>

      {/* Sidebar / Settings Panel */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
              className="fixed top-0 left-0 bottom-0 w-[320px] bg-white/20 dark:bg-black/40 backdrop-blur-3xl border-r border-white/20 dark:border-white/10 z-50 flex flex-col shadow-2xl text-white"
            >
              <div className="p-6 flex items-center justify-between border-b border-white/20 dark:border-white/10">
                <h2 className="text-lg font-bold flex items-center gap-2 text-white tracking-tight drop-shadow-md">
                  <Settings size={20} className="text-white/80" /> Settings
                </h2>
                <button 
                  onClick={() => setIsSidebarOpen(false)} 
                  className="p-2 rounded-full hover:bg-white/20 dark:hover:bg-black/40 transition-colors text-white"
                >
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-6 flex-1 overflow-y-auto space-y-8">
                {/* Profile Settings */}
                <div>
                  <h3 className="text-xs font-bold tracking-widest uppercase text-white/60 mb-4 drop-shadow-md">
                    Account
                  </h3>
                  <div className="space-y-2">
                    <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 dark:hover:bg-black/30 transition-colors text-left font-medium">
                      <User size={18} className="text-white/70" /> Edit Profile
                    </button>
                    <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 dark:hover:bg-black/30 transition-colors text-left font-medium">
                      <Bell size={18} className="text-white/70" /> Notifications
                    </button>
                    <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 dark:hover:bg-black/30 transition-colors text-left font-medium">
                      <Shield size={18} className="text-white/70" /> Privacy & Security
                    </button>
                  </div>
                </div>

                {/* System Settings */}
                <div>
                  <h3 className="text-xs font-bold tracking-widest uppercase text-white/60 mb-4 drop-shadow-md">
                    System
                  </h3>
                  <div className="space-y-2">
                    <div className="w-full flex items-center justify-between p-3 rounded-xl font-medium">
                      <div className="flex items-center gap-3">
                        {isDark ? <Moon size={18} className="text-white/70" /> : <Sun size={18} className="text-white/70" />}
                        Dark Mode
                      </div>
                      {/* Custom Toggle Switch */}
                      <button 
                        onClick={toggleTheme}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors border border-white/20 ${isDark ? 'bg-yellow-500' : 'bg-white/30'}`}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isDark ? 'translate-x-6' : 'translate-x-1'}`} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Theme Settings */}
                <div>
                  <h3 className="text-xs font-bold tracking-widest uppercase text-white/60 mb-4 drop-shadow-md">
                    Theme Colors
                  </h3>
                  <div className="space-y-2">
                    {THEMES.map((theme) => (
                      <button 
                        key={theme.id}
                        onClick={() => setActiveTheme(theme)}
                        className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors font-medium border ${
                          activeTheme.id === theme.id 
                            ? 'bg-white/20 border-white/40 shadow-sm' 
                            : 'hover:bg-white/10 border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Palette size={18} className="text-white/70" /> {theme.name}
                        </div>
                        {activeTheme.id === theme.id && <Check size={16} className="text-yellow-400 drop-shadow-sm" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-white/20 dark:border-white/10">
                <button className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-100 transition-colors font-bold border border-red-500/30">
                  <LogOut size={18} /> Sign Out
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
