import React, { useState, useEffect } from 'react';
import {
  Bell, Sun, Moon, Zap,
  Home, BookOpen, User as UserIcon,
  Bot, Book, PlaySquare, GraduationCap,
  Globe, Video, Film, Tv, Tag, Music,
  MessageCircle, Sparkles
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

      <main className="px-5 mt-4 space-y-8">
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
            <button className={`text-xs font-bold flex items-center gap-1 ${isDark ? 'text-[#7B85FE]' : 'text-indigo-600'}`}>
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
                className={`block p-4 rounded-[1.5rem] relative overflow-hidden transition-all duration-200 active:scale-95 ${
                  isDark
                    ? 'bg-[#111623] border border-[#1C2235] hover:bg-[#161C2C]'
                    : 'bg-white border border-gray-100 shadow-sm hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-inner ${mod.iconBg}`}>
                    <mod.icon size={28} strokeWidth={1.5} />
                  </div>
                  <span className={`px-2.5 py-1 rounded-md text-[9px] font-extrabold tracking-wider text-white ${mod.tagBg}`}>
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

      {/* Bottom Navigation */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-sm rounded-[2rem] p-2 flex items-center justify-around z-50 shadow-2xl border backdrop-blur-xl
        dark:bg-[#111623]/90 dark:border-[#1C2235]
        bg-white/90 border-gray-100"
      >
        <button className="flex flex-col items-center gap-1.5 px-4 py-2 text-[#7B85FE] dark:text-[#7B85FE]">
          <div className="relative">
            <Home size={22} strokeWidth={2.5} />
            <div className="absolute -inset-2 bg-indigo-500/20 rounded-full -z-10 blur-[2px]"></div>
          </div>
          <span className="text-[10px] font-bold tracking-wider">HOME</span>
        </button>
        <button className="flex flex-col items-center gap-1.5 px-4 py-2 text-gray-500 hover:text-gray-400 transition-colors">
          <BookOpen size={22} strokeWidth={2} />
          <span className="text-[10px] font-bold tracking-wider">STUDY</span>
        </button>
        <button className="flex flex-col items-center gap-1.5 px-4 py-2 text-gray-500 hover:text-gray-400 transition-colors">
          <UserIcon size={22} strokeWidth={2} />
          <span className="text-[10px] font-bold tracking-wider">PROFILE</span>
        </button>
      </div>
    </div>
  );
}
