import React from 'react';
import { Bell, Sun, Moon, Sparkles } from 'lucide-react';
import { UserConfig } from '../types';
import { ImageWithFallback } from './ImageWithFallback';

interface HeaderProps {
  user: UserConfig;
  isDark: boolean;
  onToggleTheme: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenNameModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  isDark,
  onToggleTheme,
  onOpenNameModal,
}) => {
  const displayName = user.name.trim() || 'Student';

  return (
    <header className="flex items-center justify-between px-5 py-4 pt-8">
      <div
        onClick={onOpenNameModal}
        className="flex items-center gap-3 cursor-pointer group hover:opacity-90 transition-opacity"
        title="Click to edit name"
      >
        <div className="relative">
          <ImageWithFallback
            src={user.avatarUrl}
            alt={displayName}
            fallbackText={displayName}
            className="w-12 h-12 rounded-full object-cover border-[1.5px] border-indigo-400 p-[2px] transition-transform group-hover:scale-105"
            containerClassName="w-12 h-12 rounded-full border-[1.5px] border-indigo-400"
          />
        </div>
        <div>
          <h1 className="text-lg font-bold flex items-center gap-1.5 tracking-tight group-hover:text-indigo-400 transition-colors">
            Hello, {displayName} 🐉!
          </h1>
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-gray-400 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-[#00E676] animate-pulse"></span>
            ACTIVE NOW
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onToggleTheme}
          aria-label="Toggle dark/light mode"
          className={`p-2.5 rounded-full transition-transform active:scale-90 ${
            isDark
              ? 'bg-[#111623] text-yellow-500 border border-[#1C2235]'
              : 'bg-white text-yellow-600 shadow-sm border border-gray-200'
          }`}
        >
          {isDark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <button
          aria-label="Notifications"
          className={`p-2.5 rounded-full transition-transform active:scale-90 ${
            isDark
              ? 'bg-[#111623] text-gray-300 border border-[#1C2235]'
              : 'bg-white text-gray-700 shadow-sm border border-gray-200'
          }`}
        >
          <Bell size={20} />
        </button>
      </div>
    </header>
  );
};
