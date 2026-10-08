import React from 'react';
import { Bell, Sun, Moon, Palette } from 'lucide-react';
import { UserConfig, ThemeId } from '../types';
import { THEME_OPTIONS } from '../themes';
import { ImageWithFallback } from './ImageWithFallback';

interface HeaderProps {
  user: UserConfig;
  isDark: boolean;
  themeId: ThemeId;
  onCycleTheme: () => void;
  onToggleTheme: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenNameModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  isDark,
  themeId,
  onCycleTheme,
  onToggleTheme,
  onOpenNameModal,
}) => {
  const displayName = user.name.trim() || 'Student';
  const currentTheme = THEME_OPTIONS.find(t => t.id === themeId) || THEME_OPTIONS[0];

  return (
    <header className="flex items-center justify-between px-5 py-4 pt-7 relative z-20">
      <div
        onClick={onOpenNameModal}
        className="flex items-center gap-3 cursor-pointer group hover:opacity-95 transition-all"
        title="Click to edit name"
      >
        <div className="relative">
          <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-indigo-500/30 to-purple-500/30 blur-[4px] -z-10 group-hover:opacity-100 opacity-60 transition-opacity"></div>
          <ImageWithFallback
            src={user.avatarUrl}
            alt={displayName}
            fallbackText={displayName}
            className="w-12 h-12 rounded-full object-cover border-[1.5px] border-indigo-400/80 p-[2px] transition-transform group-hover:scale-105 shadow-md"
            containerClassName="w-12 h-12 rounded-full border-[1.5px] border-indigo-400/80"
          />
        </div>
        <div>
          <h1 className="text-lg font-bold flex items-center gap-1.5 tracking-tight group-hover:text-indigo-400 transition-colors">
            Hello, {displayName} 🐉!
          </h1>
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wider mt-0.5">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full liquid-glass-surface ${
              isDark 
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.15)]' 
                : 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
            }`}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse"></span>
              ACTIVE NOW
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* Quick Theme Switcher Button */}
        <button
          onClick={onCycleTheme}
          title={`Theme: ${currentTheme.name} (Click to switch)`}
          aria-label="Cycle liquid glass theme"
          className={`p-2.5 rounded-full flex items-center gap-1.5 transition-all duration-300 active:scale-90 liquid-glass-surface liquid-specular-rim ${
            isDark
              ? 'bg-white/[0.06] text-indigo-300 border border-white/10 hover:bg-white/[0.1] shadow-[0_4px_16px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.2)]'
              : 'bg-white/75 text-indigo-600 border border-white/80 hover:bg-white/95 shadow-[0_4px_14px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.9)]'
          }`}
        >
          <Palette size={18} className="drop-shadow-[0_0_8px_rgba(99,102,241,0.5)]" />
        </button>

        {/* Light/Dark Toggle */}
        <button
          onClick={onToggleTheme}
          aria-label="Toggle dark/light mode"
          className={`p-2.5 rounded-full transition-all duration-300 active:scale-90 liquid-glass-surface liquid-specular-rim ${
            isDark
              ? 'bg-white/[0.05] text-amber-400 border border-white/10 hover:bg-white/[0.09] shadow-[0_4px_16px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.2)]'
              : 'bg-white/70 text-amber-600 border border-white/80 hover:bg-white/90 shadow-[0_4px_14px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.9)]'
          }`}
        >
          {isDark ? <Sun size={19} className="drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]" /> : <Moon size={19} />}
        </button>

        {/* Notifications */}
        <button
          aria-label="Notifications"
          className={`p-2.5 rounded-full transition-all duration-300 active:scale-90 liquid-glass-surface liquid-specular-rim ${
            isDark
              ? 'bg-white/[0.05] text-gray-300 border border-white/10 hover:bg-white/[0.09] shadow-[0_4px_16px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.2)]'
              : 'bg-white/70 text-gray-700 border border-white/80 hover:bg-white/90 shadow-[0_4px_14px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.9)]'
          }`}
        >
          <Bell size={19} />
        </button>
      </div>
    </header>
  );
};

