import React from 'react';
import { Bell, Sun, Moon, Palette, Zap, Droplets } from 'lucide-react';
import { UserConfig, ThemeId } from '../types';
import { THEME_OPTIONS } from '../themes';
import { ImageWithFallback } from './ImageWithFallback';

interface HeaderProps {
  user: UserConfig;
  isDark: boolean;
  themeId: ThemeId;
  isUltraLite?: boolean;
  onCycleTheme: () => void;
  onToggleTheme: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenNameModal: () => void;
  onToggleUltraLite?: () => void;
  onOpenGlassSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  isDark,
  themeId,
  isUltraLite = false,
  onCycleTheme,
  onToggleTheme,
  onOpenNameModal,
  onToggleUltraLite,
  onOpenGlassSettings,
}) => {
  const displayName = user.name.trim() || 'Student';
  const currentTheme = THEME_OPTIONS.find(t => t.id === themeId) || THEME_OPTIONS[0];

  return (
    <header
      className="flex items-center justify-between px-5 py-4 relative z-20"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top, 0px), 28px))' }}
    >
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
          <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-wider mt-0.5">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${
              isDark 
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                : 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
            }`}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse"></span>
              ONLINE
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Quick Theme Switcher Button */}
        <button
          onClick={onCycleTheme}
          title={`Theme: ${currentTheme.name} (Click to switch)`}
          aria-label="Cycle theme"
          className={`w-10 h-10 rounded-full flex items-center justify-center liquid-glass-surface liquid-specular-rim spring-interactive ${
            isDark
              ? 'bg-gradient-to-b from-white/[0.14] to-white/[0.05] text-indigo-300 border border-white/[0.18] shadow-[0_8px_20px_rgba(0,0,0,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.28)] hover:border-indigo-400/50'
              : 'bg-gradient-to-b from-white/95 to-indigo-50/60 text-indigo-600 border border-white shadow-[0_6px_16px_rgba(99,102,241,0.12),inset_0_1.5px_2px_rgba(255,255,255,1)] hover:border-indigo-300/70'
          }`}
        >
          <Palette size={18} />
        </button>

        {/* Light/Dark Toggle */}
        <button
          onClick={onToggleTheme}
          aria-label="Toggle dark/light mode"
          className={`w-10 h-10 rounded-full flex items-center justify-center liquid-glass-surface liquid-specular-rim spring-interactive ${
            isDark
              ? 'bg-gradient-to-b from-white/[0.14] to-white/[0.05] text-amber-300 border border-white/[0.18] shadow-[0_8px_20px_rgba(0,0,0,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.28)] hover:border-amber-400/50'
              : 'bg-gradient-to-b from-white/95 to-amber-50/60 text-amber-600 border border-white shadow-[0_6px_16px_rgba(245,158,11,0.12),inset_0_1.5px_2px_rgba(255,255,255,1)] hover:border-amber-300/70'
          }`}
        >
          {isDark ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        {/* Notifications */}
        <button
          aria-label="Notifications"
          className={`w-10 h-10 rounded-full flex items-center justify-center relative liquid-glass-surface liquid-specular-rim spring-interactive ${
            isDark
              ? 'bg-gradient-to-b from-white/[0.14] to-white/[0.05] text-gray-100 border border-white/[0.18] shadow-[0_8px_20px_rgba(0,0,0,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.28)]'
              : 'bg-gradient-to-b from-white/95 to-indigo-50/60 text-gray-700 border border-white shadow-[0_6px_16px_rgba(99,102,241,0.12),inset_0_1.5px_2px_rgba(255,255,255,1)]'
          }`}
        >
          <Bell size={19} />
          <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.9)] animate-pulse" />
        </button>
      </div>
    </header>
  );
};
