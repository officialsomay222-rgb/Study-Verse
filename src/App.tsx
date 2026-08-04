import React, { useState, useEffect } from 'react';
import {
  Bell, Sun, Moon, Zap,
  Home, BookOpen, User as UserIcon,
  Bot, Book, PlaySquare, GraduationCap,
  Globe, Video, Film, Tv, Tag, Music,
  MessageCircle, Sparkles, ChevronRight, Shield, LogOut, Crown
} from 'lucide-react';

const MODULES = [
  { id: 1, name: 'Ratna BhAi', desc: 'Your 24/7 AI Tutor', tag: 'POPULAR', tagBg: 'bg-[#5B63E6]', icon: Bot, iconBg: 'bg-[#2A2E3D] text-white' },
  { id: 2, name: 'Physics Wallah', desc: 'Access PW Premium Lectures', tag: 'PW', tagBg: 'bg-[#3156E3]', icon: Book, iconBg: 'bg-white text-black', url: 'https://pwthor.live/study/batches' },
  { id: 3, name: 'Unacademy', desc: 'Browse Batches &\nLectures', tag: 'NEW', tagBg: 'bg-[#5B63E6]', icon: PlaySquare, iconBg: 'bg-[#00B4D8] text-white', url: 'https://deltastudy.site/study-v2/batches' },
  { id: 4, name: 'Next Toppers', desc: 'Premium Courses &\nMaterial', tag: 'COURSES', tagBg: 'bg-[#5B63E6]', icon: GraduationCap, iconBg: 'bg-[#00C49F] text-white' },
  { id: 5, name: 'KGS', desc: 'Khan Global Studies', tag: 'PREMIUM', tagBg: 'bg-[#5B63E6]', icon: Globe, iconBg: 'bg-white text-blue-800' },
  { id: 6, name: 'Vidyakul', desc: 'Regional Boards\nBatches', tag: 'NEW', tagBg: 'bg-[#5B63E6]', icon: Video, iconBg: 'bg-[#5B63E6] text-white' },
  { id: 7, name: 'Anime Speaks', desc: 'Watch Movies, Series &\nAnime for Free', tag: 'MOVIES', tagBg: 'bg-[#5B63E6]', icon: Film, iconBg: 'bg-white text-purple-600' },
  { id: 8, name: 'Real OTT\nSelling', desc: 'OTT Subscriptions at\nLow Prices', tag: 'OTT', tagBg: 'bg-[#5B63E6]', icon: Tv, iconBg: 'bg-slate-800 text-white' },
  { id: 9, name: 'Coupon Wallah', desc: 'Exclusive PW Coupon\nCodes', tag: 'COUPONS', tagBg: 'bg-[#5B63E6]', icon: Tag, iconBg: 'bg-[#E33171] text-white' },
  { id: 10, name: 'Chill Ratna', desc: 'Feel High Quality Music', tag: 'MUSIC', tagBg: 'bg-[#5B63E6]', icon: Music, iconBg: 'bg-[#E3315B] text-white' },
  { id: 11, name: 'Support Bot', desc: 'Get Help & Support', tag: 'HELP', tagBg: 'bg-[#3156E3]', icon: MessageCircle, iconBg: 'bg-[#1A1D27] text-white' },
];

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [activeTab, setActiveTab] = useState<'home' | 'owner' | 'profile'>('home');

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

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

  return (
    <div className={`min-h-screen font-sans pb-28 transition-colors duration-300 selection:bg-indigo-500/30 ${isDark ? 'bg-[#090C15] text-white' : 'bg-gray-50 text-gray-900'}`}>
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-4 pt-8">
        <div className="flex items-center gap-3">
          <div className="relative">
            <img
              src="https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg"
              alt="Profile Avatar"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border-[1.5px] border-indigo-400 p-[2px]"
            />
          </div>
          <div>
            <h1 className="text-lg font-bold flex items-center gap-1.5 tracking-tight">
              Hello, BABA TILLU 🐉!
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-gray-400 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-[#00E676]"></span>
              ACTIVE NOW
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className={`p-2.5 rounded-full transition-colors ${isDark ? 'bg-[#111623] text-yellow-500' : 'bg-white text-yellow-600 shadow-sm border border-gray-100'}`}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button className={`p-2.5 rounded-full transition-colors ${isDark ? 'bg-[#111623] text-gray-300' : 'bg-white text-gray-700 shadow-sm border border-gray-100'}`}>
            <Bell size={20} />
          </button>
        </div>
      </header>

      {activeTab === 'home' && (
        <main className="px-5 mt-4 space-y-8 animate-in fade-in zoom-in-95 duration-300">
          {/* Welcome Card */}
          <div className={`relative overflow-hidden rounded-[1.75rem] p-6 ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white shadow-md border border-gray-100'}`}>
            {/* Subtle gradient glowing orbs in background */}
            {isDark && (
              <>
                <div className="absolute top-[-20%] right-[-10%] w-48 h-48 bg-indigo-500/10 rounded-full blur-[40px] pointer-events-none"></div>
                <div className="absolute bottom-[-20%] left-[-10%] w-48 h-48 bg-purple-500/10 rounded-full blur-[40px] pointer-events-none"></div>
              </>
            )}

            <div className="relative z-10">
              <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-extrabold tracking-wide mb-5 ${isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'}`}>
                <Sparkles size={14} className="fill-current opacity-70" /> WELCOME BACK
              </div>

              <div className="relative">
                <span className={`absolute -left-2 -top-1 text-4xl font-serif leading-none ${isDark ? 'text-gray-700' : 'text-gray-300'}`}>"</span>
                <blockquote className={`text-[17px] font-semibold leading-[1.4] indent-3 tracking-tight ${isDark ? 'text-gray-100' : 'text-gray-800'}`}>
                  Gold medals aren't really made of gold. They're made of sweat, determination, and a hard-to-find alloy called guts.
                </blockquote>
              </div>
              
              <div className={`mt-4 text-right text-sm font-semibold ${isDark ? 'text-[#7B85FE]' : 'text-indigo-600'}`}>
                — Dan Gable
              </div>
            </div>
          </div>

          {/* Modules Grid */}
          <div>
            <div className="flex items-center justify-between mb-4 px-1">
              <h2 className="text-xs font-extrabold tracking-[0.15em] uppercase text-gray-500">
                All Modules
              </h2>
              <button className={`text-xs font-bold flex items-center gap-1 hover:opacity-80 transition-opacity ${isDark ? 'text-[#7B85FE]' : 'text-indigo-600'}`}>
                View All <Zap size={14} className="fill-current" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {MODULES.map((mod) => (
                <a
                  href={mod.url || '#'}
                  key={mod.id}
                  target={mod.url ? "_blank" : undefined}
                  rel={mod.url ? "noopener noreferrer" : undefined}
                  className={`block p-4 rounded-[1.5rem] relative overflow-hidden transition-all duration-300 hover:-translate-y-1 active:scale-95 ${
                    isDark
                      ? 'bg-[#111623] border border-[#1C2235] hover:bg-[#161C2C] hover:border-[#2A3441] shadow-lg shadow-black/20 hover:shadow-indigo-500/10'
                      : 'bg-white border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-100'
                  }`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-inner transition-transform group-hover:scale-110 ${mod.iconBg}`}>
                      <mod.icon size={28} strokeWidth={1.5} />
                    </div>
                    <span className={`px-2.5 py-1 rounded-md text-[9px] font-extrabold tracking-wider text-white shadow-sm ${mod.tagBg}`}>
                      {mod.tag}
                    </span>
                  </div>
                  
                  <h3 className={`font-bold text-[15px] mb-1 leading-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
                    {mod.name.split('\n').map((line, i) => (
                      <React.Fragment key={i}>
                        {line}
                        {i < mod.name.split('\n').length - 1 && <br />}
                      </React.Fragment>
                    ))}
                  </h3>
                  
                  <p className="text-[12px] text-gray-400 font-medium leading-snug">
                    {mod.desc.split('\n').map((line, i) => (
                      <React.Fragment key={i}>
                        {line}
                        {i < mod.desc.split('\n').length - 1 && <br />}
                      </React.Fragment>
                    ))}
                  </p>
                </a>
              ))}
            </div>
          </div>
        </main>
      )}

      {activeTab === 'owner' && (
        <main className="px-5 mt-4 space-y-6 pb-8 animate-in fade-in zoom-in-95 duration-300">
          <style>{`
            @keyframes float {
              0%, 100% { transform: translateY(0px); }
              50% { transform: translateY(-12px); }
            }
            .animate-float {
              animation: float 4s ease-in-out infinite;
            }
          `}</style>
          <div className="flex flex-col items-center justify-center pt-8 pb-4 text-center">
            <div className="relative w-32 h-32 mb-6 animate-float transform-gpu">
              <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-full animate-[spin_4s_linear_infinite] opacity-20 blur-xl"></div>
              <img
                src="https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg"
                alt="Owner"
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-full object-cover border-4 border-[#111623] shadow-2xl relative z-10"
              />
              <div className="absolute -bottom-2 -right-2 bg-gradient-to-r from-yellow-400 to-yellow-600 w-10 h-10 rounded-full flex items-center justify-center border-4 border-[#090C15] z-20">
                <Crown size={20} className="text-black" />
              </div>
            </div>
            <h2 className={`text-3xl font-bold mb-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 bg-clip-text text-transparent transform-gpu ${isDark ? '' : 'drop-shadow-sm'}`}>Owner_Official</h2>
            <p className={`text-sm max-w-[250px] mx-auto ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
              Creator and maintainer of this platform. Dedicated to providing the best learning experience.
            </p>
          </div>
          
          <div className={`p-6 rounded-[1.5rem] ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'}`}>
            <h3 className={`font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>About the Platform</h3>
            <p className={`text-sm leading-relaxed mb-4 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              This platform aggregates top educational resources to make learning accessible and organized for everyone. Explore modules, track progress, and learn effortlessly.
            </p>
            <div className="flex gap-3 mt-6">
              <button className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white font-bold py-3 rounded-xl transition-colors text-sm shadow-lg shadow-indigo-500/20 active:scale-95">
                Follow Updates
              </button>
              <button className={`flex-1 font-bold py-3 rounded-xl transition-colors text-sm active:scale-95 ${isDark ? 'bg-[#1C2235] hover:bg-[#252D45] text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-900'}`}>
                Contact
              </button>
            </div>
          </div>
        </main>
      )}

      {activeTab === 'profile' && (
        <main className="px-5 mt-4 space-y-6 pb-8 animate-in fade-in zoom-in-95 duration-300">
          {/* Profile Header */}
          <div className="flex flex-col items-center justify-center pt-6 pb-4">
            <div className="relative">
              <img
                src="https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg"
                alt="Profile Avatar"
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-full object-cover border-4 border-[#111623] shadow-xl"
              />
              <div className="absolute bottom-0 right-0 w-6 h-6 bg-[#00E676] border-2 border-[#111623] rounded-full"></div>
            </div>
            <h2 className={`mt-4 text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>BABA TILLU</h2>
            <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>officialsomay222@gmail.com</p>
            
            <div className="flex items-center gap-2 mt-3">
              <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 rounded-full text-xs font-bold tracking-wider border border-indigo-500/20 shadow-inner">
                PRO MEMBER
              </span>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className={`p-4 rounded-[1.5rem] flex flex-col items-center justify-center transition-transform hover:-translate-y-1 ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'}`}>
              <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>12</span>
              <span className="text-[10px] font-bold tracking-wider text-gray-500 mt-1">COURSES</span>
            </div>
            <div className={`p-4 rounded-[1.5rem] flex flex-col items-center justify-center transition-transform hover:-translate-y-1 ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'}`}>
              <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>48</span>
              <span className="text-[10px] font-bold tracking-wider text-gray-500 mt-1">HOURS</span>
            </div>
            <div className={`p-4 rounded-[1.5rem] flex flex-col items-center justify-center transition-transform hover:-translate-y-1 ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'}`}>
              <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>8</span>
              <span className="text-[10px] font-bold tracking-wider text-gray-500 mt-1">CERTIFICATES</span>
            </div>
          </div>

          {/* Settings List */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold tracking-[0.15em] uppercase text-gray-500 px-1 pt-2">Settings</h3>
            
            <div className={`rounded-[1.5rem] overflow-hidden ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'}`}>
              <button className="w-full flex items-center justify-between p-4 active:bg-black/5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'}`}>
                    <UserIcon size={18} />
                  </div>
                  <span className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>Edit Profile</span>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
              </button>
              <div className={`h-[1px] w-full ${isDark ? 'bg-[#1C2235]' : 'bg-gray-50'}`}></div>
              <button className="w-full flex items-center justify-between p-4 active:bg-black/5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'}`}>
                    <Bell size={18} />
                  </div>
                  <span className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>Notifications</span>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
              </button>
              <div className={`h-[1px] w-full ${isDark ? 'bg-[#1C2235]' : 'bg-gray-50'}`}></div>
              <button className="w-full flex items-center justify-between p-4 active:bg-black/5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'}`}>
                    <Shield size={18} />
                  </div>
                  <span className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>Privacy & Security</span>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
              </button>
            </div>
          </div>
          
          <div className="pt-4">
            <button className="w-full flex items-center justify-center gap-2 p-4 rounded-[1.5rem] bg-red-500/10 hover:bg-red-500/20 text-red-500 font-bold active:scale-[0.98] transition-all">
              <LogOut size={18} />
              Sign Out
            </button>
          </div>
        </main>
      )}

      {/* Bottom Navigation */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-sm rounded-[2rem] p-2 flex items-center justify-around z-50 shadow-2xl border backdrop-blur-xl
        dark:bg-[#111623]/90 dark:border-[#1C2235]
        bg-white/90 border-gray-100"
      >
        <button 
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 transition-all active:scale-90 ${activeTab === 'home' ? 'text-[#7B85FE]' : 'text-gray-500 hover:text-gray-400'}`}
        >
          <div className="relative">
            <Home size={22} strokeWidth={activeTab === 'home' ? 2.5 : 2} className={activeTab === 'home' ? 'drop-shadow-lg' : ''} />
            {activeTab === 'home' && <div className="absolute -inset-2 bg-indigo-500/20 rounded-full -z-10 blur-[4px]"></div>}
          </div>
          <span className={`text-[10px] font-bold tracking-wider ${activeTab === 'home' ? 'opacity-100' : 'opacity-70'}`}>HOME</span>
        </button>

        <button 
          onClick={() => setActiveTab('owner')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 transition-all active:scale-90 ${activeTab === 'owner' ? 'text-[#7B85FE]' : 'text-gray-500 hover:text-gray-400'}`}
        >
          <div className="relative flex items-center justify-center w-7 h-7 rounded-full shadow-inner">
            <img 
              src="https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg" 
              className={`w-full h-full rounded-full object-cover transition-all ${activeTab === 'owner' ? 'border-2 border-[#7B85FE] shadow-lg shadow-indigo-500/40' : 'opacity-70 grayscale'}`} 
              alt="Owner"
              referrerPolicy="no-referrer"
            />
            {activeTab === 'owner' && <div className="absolute -inset-3 bg-indigo-500/20 rounded-full -z-10 blur-[4px]"></div>}
          </div>
          <span className={`text-[10px] font-bold tracking-wider ${activeTab === 'owner' ? 'opacity-100' : 'opacity-70'}`}>OWNER</span>
        </button>

        <button 
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center gap-1.5 px-4 py-2 transition-all active:scale-90 ${activeTab === 'profile' ? 'text-[#7B85FE]' : 'text-gray-500 hover:text-gray-400'}`}
        >
          <div className="relative">
            <UserIcon size={22} strokeWidth={activeTab === 'profile' ? 2.5 : 2} className={activeTab === 'profile' ? 'drop-shadow-lg' : ''} />
            {activeTab === 'profile' && <div className="absolute -inset-2 bg-indigo-500/20 rounded-full -z-10 blur-[4px]"></div>}
          </div>
          <span className={`text-[10px] font-bold tracking-wider ${activeTab === 'profile' ? 'opacity-100' : 'opacity-70'}`}>PROFILE</span>
        </button>
      </div>
    </div>
  );
}
