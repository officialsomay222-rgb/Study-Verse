import React from 'react';
import { Bell, Sun, Moon, Palette, Zap, Droplets, Sliders } from 'lucide-react';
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

      <div className="flex items-center gap-2">
        {/* Quick Optical Settings Drawer Button */}
        {onOpenGlassSettings && (
          <button
            onClick={onOpenGlassSettings}
            title="Open Optics & Engine Settings"
            aria-label="Open Optics Settings"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-90 ${
              isDark
                ? 'bg-white/[0.07] text-cyan-300 border border-white/[0.12] hover:bg-white/[0.12] hover:border-cyan-400/40'
                : 'bg-white/80 text-cyan-600 border border-black/[0.06] hover:bg-white hover:border-cyan-200'
            }`}
          >
            <Sliders size={18} />
          </button>
        )}

        {/* Quick Theme Switcher Button */}
        <button
          onClick={onCycleTheme}
          title={`Theme: ${currentTheme.name} (Click to switch)`}
          aria-label="Cycle theme"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-90 ${
            isDark
              ? 'bg-white/[0.07] text-indigo-300 border border-white/[0.12] hover:bg-white/[0.12] hover:border-indigo-400/40'
              : 'bg-white/80 text-indigo-600 border border-black/[0.06] hover:bg-white hover:border-indigo-300/60'
          }`}
        >
          <Palette size={18} />
        </button>

        {/* Light/Dark Toggle */}
        <button
          onClick={onToggleTheme}
          aria-label="Toggle dark/light mode"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-90 ${
            isDark
              ? 'bg-white/[0.07] text-amber-400 border border-white/[0.12] hover:bg-white/[0.12] hover:border-amber-400/40'
              : 'bg-white/80 text-amber-600 border border-black/[0.06] hover:bg-white hover:border-amber-300/60'
          }`}
        >
          {isDark ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        {/* Notifications */}
        <button
          aria-label="Notifications"
          className={`w-10 h-10 rounded-full flex items-center justify-center relative transition-all duration-300 hover:scale-105 active:scale-90 ${
            isDark
              ? 'bg-white/[0.07] text-gray-200 border border-white/[0.12] hover:bg-white/[0.12]'
              : 'bg-white/80 text-gray-700 border border-black/[0.06] hover:bg-white'
          }`}
        >
          <Bell size={19} />
          <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
        </button>
      </div>
    </header>
  );
};
