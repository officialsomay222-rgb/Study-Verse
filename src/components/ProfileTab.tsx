import React, { useState } from 'react';
import {
  User as UserIcon, Shield, ShieldCheck, LogOut, ChevronRight, Edit3, Sparkles, Palette, Check, Sliders, Zap, RotateCw, Smartphone, Copy, Users, Crown, Star, Layout
} from 'lucide-react';
import { AppRole, UserConfig, ThemeId, GlassSettings, NavBarMode, SuperProfileState, TeamChatAccessState } from '../types';
import { THEME_OPTIONS } from '../themes';
import { ImageWithFallback } from './ImageWithFallback';

interface ProfileTabProps {
  user: UserConfig;
  userRole?: AppRole;
  isDark: boolean;
  themeId: ThemeId;
  themeMode?: 'auto' | 'manual';
  onEnableAutoTheme?: () => void;
  isUltraLite?: boolean;
  glassSettings?: GlassSettings;
  onUpdateGlassSettings?: (settings: GlassSettings) => void;
  onSelectTheme: (id: ThemeId) => void;
  onOpenNameModal: () => void;
  onOpenGlassSettings: () => void;
  onToggleUltraLite?: () => void;
  superProfile?: SuperProfileState | null;
  onOpenSuperProfile?: () => void;
  teamChatAccess?: TeamChatAccessState | null;
  onOpenTeamChatAccess?: () => void;
  onOpenAdminWorkspace?: () => void;
  onOpenUserAdmin?: () => void;
  onSignOut?: () => void;
  unreadChatCount?: number;
  registeredUsersCount?: number;
}

export const ProfileTab: React.FC<ProfileTabProps> = React.memo(({
  user,
  userRole = 'user',
  isDark,
  themeId,
  themeMode = 'auto',
  onEnableAutoTheme,
  isUltraLite = false,
  glassSettings,
  onUpdateGlassSettings,
  onSelectTheme,
  onOpenNameModal,
  onOpenGlassSettings,
  onToggleUltraLite,
  superProfile,
  onOpenSuperProfile,
  teamChatAccess,
  onOpenTeamChatAccess,
  onOpenAdminWorkspace,
  onOpenUserAdmin,
  onSignOut,
  unreadChatCount = 0,
  registeredUsersCount = 0,
}) => {
  const displayName = user.name.trim() || 'Student User';
  const isFullOfGlass = themeId === 'full-of-glass';
  const isSuperActive = Boolean(superProfile?.activated);
  const isTeamChatActive = Boolean(teamChatAccess?.activated);
  const [copiedUserId, setCopiedUserId] = useState(false);

  const roleMeta = (() => {
    switch (userRole) {
      case 'owner':
        return {
          label: 'OWNER',
          Icon: Crown,
          pillClass: isDark
            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40 shadow-[0_0_14px_rgba(245,158,11,0.25)]'
            : 'bg-amber-50 text-amber-700 border border-amber-300',
        };
      case 'admin':
        return {
          label: 'ADMIN',
          Icon: ShieldCheck,
          pillClass: isDark
            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35 shadow-[0_0_12px_rgba(6,182,212,0.22)]'
            : 'bg-cyan-50 text-cyan-700 border border-cyan-200',
        };
      case 'vip':
        return {
          label: 'VIP USER',
          Icon: Star,
          pillClass: isDark
            ? 'bg-purple-500/20 text-purple-200 border border-purple-400/40 shadow-[0_0_14px_rgba(168,85,247,0.28)]'
            : 'bg-purple-50 text-purple-700 border border-purple-200',
        };
      default:
        return {
          label: 'NORMAL USER',
          Icon: Sparkles,
          pillClass: isDark
            ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 shadow-[0_0_12px_rgba(99,102,241,0.2)]'
            : 'bg-indigo-50 text-indigo-600 border border-indigo-200',
        };
    }
  })();
  const RoleIcon = roleMeta.Icon;

  const handleCopyMyId = () => {
    if (!user.userId) return;
    navigator.clipboard?.writeText(user.userId).then(() => {
      setCopiedUserId(true);
      setTimeout(() => setCopiedUserId(false), 2000);
    });
  };

  return (
    <main className="px-5 mt-4 space-y-7 pb-48 animate-in fade-in zoom-in-95 duration-300 relative z-10">
      {/* Liquid Glass Profile Header with 3D Parallax */}
      <div className={`p-6 rounded-[2rem] text-center relative overflow-hidden transition-all duration-300 liquid-glass-surface liquid-specular-rim parallax-float-hero animate-card-spring ${
        isFullOfGlass
          ? 'bg-gradient-to-br from-white/[0.15] via-cyan-300/[0.06] to-white/[0.04] border border-white/45 shadow-[0_22px_54px_rgba(6,182,212,0.22),inset_0_2px_3px_rgba(255,255,255,0.6)]'
          : isDark 
          ? 'bg-gradient-to-br from-[#16203D]/85 via-[#0E1529]/82 to-[#0B1020]/88 border border-white/[0.16] shadow-[0_20px_48px_rgba(0,0,0,0.52),0_0_28px_rgba(99,102,241,0.14),inset_0_1.5px_2.5px_rgba(255,255,255,0.26)]' 
          : 'bg-gradient-to-br from-white/92 via-indigo-50/40 to-white/82 border border-white shadow-[0_18px_42px_rgba(99,102,241,0.12),inset_0_2px_3px_rgba(255,255,255,1)]'
      }`}>
        <div
          className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent pointer-events-none z-10"
          aria-hidden="true"
        />
        <div className="flex flex-col items-center justify-center relative z-10">
          <div className="relative group cursor-pointer" onClick={onOpenNameModal}>
            <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-indigo-500/40 to-purple-500/40 blur-[6px] -z-10 group-hover:opacity-100 opacity-60 transition-opacity"></div>
            <ImageWithFallback
              src={user.avatarUrl}
              alt={displayName}
              fallbackText={displayName}
              className="w-24 h-24 rounded-full object-cover border-3 border-indigo-400/80 shadow-xl group-hover:scale-105 transition-transform"
              containerClassName="w-24 h-24 rounded-full border-3 border-indigo-400/80"
            />
            <div className="absolute bottom-0 right-0 w-8 h-8 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-full flex items-center justify-center border-2 border-[#070913] shadow-lg group-hover:scale-110 transition-transform">
              <Edit3 size={14} />
            </div>
          </div>

          <h2 className={`mt-4 text-2xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
            {displayName}
          </h2>

          {(user.username || user.email) && (
            <div className="mt-1 space-y-0.5">
              {user.username && (
                <p className={`text-xs font-mono font-bold ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
                  @{user.username}
                </p>
              )}
              {user.email && (
                <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {user.email}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 mt-2.5">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold tracking-wide liquid-glass-surface ${roleMeta.pillClass}`}>
              <RoleIcon size={12} /> {roleMeta.label}
            </span>
            {user.username ? (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`@${user.username}`).then(() => {
                    setCopiedUserId(true);
                    setTimeout(() => setCopiedUserId(false), 2000);
                  });
                }}
                title="Tap to copy your username"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  copiedUserId
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-gray-300 border border-white/15'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200'
                }`}
              >
                <span>@{user.username}</span>
                {copiedUserId ? <Check size={11} /> : <Copy size={11} />}
              </button>
            ) : user.userId ? (
              <button
                type="button"
                onClick={handleCopyMyId}
                title="Tap to copy your User ID"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  copiedUserId
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-gray-300 border border-white/15'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200'
                }`}
              >
                <span>ID: {user.userId}</span>
                {copiedUserId ? <Check size={11} /> : <Copy size={11} />}
              </button>
            ) : null}
          </div>

          <button
            onClick={onOpenNameModal}
            className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-bold shadow-[0_10px_24px_rgba(99,102,241,0.32),inset_0_1.5px_2px_rgba(255,255,255,0.45)] spring-interactive liquid-specular-rim"
          >
            Edit Profile & Photo
          </button>
        </div>
      </div>

      {/* Theme & Appearance Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-extrabold tracking-[0.16em] uppercase text-gray-400 dark:text-gray-400 flex items-center gap-2">
            <Palette size={14} className="text-indigo-400" />
            Liquid Glass Themes
          </h3>
          <span className="text-[10px] font-extrabold tracking-wider text-indigo-400 dark:text-indigo-300">
            {THEME_OPTIONS.length} THEMES
          </span>
        </div>

        {onEnableAutoTheme && (
          <button
            type="button"
            onClick={() => {
              onEnableAutoTheme();
              if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
                navigator.vibrate(10);
              }
            }}
            className={`w-full p-3.5 rounded-[1.5rem] flex items-center justify-between gap-3 text-left transition-all spring-interactive liquid-glass-surface liquid-specular-rim cursor-pointer ${
              themeMode === 'auto'
                ? isDark
                  ? 'bg-gradient-to-r from-indigo-500/20 to-cyan-500/15 border-2 border-indigo-400/90 text-white shadow-[0_10px_28px_rgba(99,102,241,0.28)]'
                  : 'bg-white/95 border-2 border-indigo-500 text-slate-900 shadow-[0_10px_28px_rgba(99,102,241,0.18)]'
                : isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.14] text-slate-200'
                : 'bg-white/85 hover:bg-white border border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  themeMode === 'auto'
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : isDark
                    ? 'bg-white/10 text-indigo-300'
                    : 'bg-indigo-50 text-indigo-600'
                }`}
              >
                <Smartphone size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight">
                  Match Phone Theme (Auto)
                </div>
                <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {themeMode === 'auto'
                    ? `Active · Synced with phone (${isDark ? 'Dark' : 'Light / White'})`
                    : 'Automatically switch Light/Dark with your phone'}
                </div>
              </div>
            </div>
            {themeMode === 'auto' && (
              <div className="w-6 h-6 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Check size={14} strokeWidth={3} />
              </div>
            )}
          </button>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_OPTIONS.map((theme) => {
            const isActive = themeId === theme.id;
            return (
              <button
                key={theme.id}
                onClick={() => {
                  onSelectTheme(theme.id);
                  if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
                    navigator.vibrate(10);
                  }
                }}
                className={`p-4 rounded-[1.75rem] text-left relative overflow-hidden group spring-interactive liquid-glass-surface liquid-specular-rim parallax-float-card-alt ${
                  isActive
                    ? isDark
                      ? 'bg-gradient-to-br from-[#1B2850]/92 to-[#101833]/92 border-2 border-indigo-400/90 shadow-[0_14px_36px_rgba(99,102,241,0.35),inset_0_1.5px_2.5px_rgba(255,255,255,0.38)]'
                      : 'bg-white/95 border-2 border-indigo-500 shadow-[0_12px_32px_rgba(99,102,241,0.22),inset_0_1.5px_2px_rgba(255,255,255,1)]'
                    : isDark
                    ? 'bg-gradient-to-br from-[#16203D]/80 to-[#0C1224]/85 border border-white/[0.15] hover:border-white/30 shadow-[0_10px_28px_rgba(0,0,0,0.38),inset_0_1px_2px_rgba(255,255,255,0.18)]'
                    : 'bg-gradient-to-br from-white/90 to-indigo-50/40 border border-white hover:border-indigo-200 shadow-[0_10px_24px_rgba(99,102,241,0.08)]'
                }`}
              >
                {/* Iridescent active border glow */}
                {isActive && (
                  <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-indigo-500/25 to-transparent rounded-bl-full pointer-events-none" />
                )}

                <div className="flex items-start justify-between mb-3 relative z-10">
                  <div className="flex items-center gap-2">
                    {/* Color Swatches */}
                    <div className="flex -space-x-1.5 p-1 rounded-full bg-black/10 dark:bg-white/5 border border-white/10">
                      {theme.previewColors.map((color, i) => (
                        <div
                          key={i}
                          className="w-4.5 h-4.5 rounded-full border border-white/40 shadow-sm"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold tracking-wider ${
                      theme.category === 'light'
                        ? 'bg-amber-400/20 text-amber-500 border border-amber-400/30'
                        : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/30'
                    }`}>
                      {theme.badge}
                    </span>
                  </div>

                  {isActive && (
                    <div className="w-6 h-6 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 text-white flex items-center justify-center shadow-md animate-in zoom-in-75">
                      <Check size={14} strokeWidth={3} />
                    </div>
                  )}
                </div>

                <div className="relative z-10">
                  <div className={`font-bold text-sm tracking-tight flex items-center gap-1.5 ${
                    isDark ? 'text-white' : 'text-gray-900'
                  }`}>
                    {theme.name}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5 line-clamp-2">
                    {theme.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean Liquid Glass Settings List */}
      <div className="space-y-3">
        <h3 className="text-xs font-extrabold tracking-[0.16em] uppercase text-gray-400 dark:text-gray-400 px-1 pt-1">
          Account Settings
        </h3>
        
        <div className={`rounded-[2rem] overflow-hidden liquid-glass-surface liquid-specular-rim parallax-float-card transition-all duration-300 ${
          isFullOfGlass
            ? 'bg-gradient-to-br from-white/[0.14] via-white/[0.07] to-cyan-300/[0.04] border border-white/40 shadow-[0_18px_44px_rgba(6,182,212,0.18),inset_0_1.5px_2.5px_rgba(255,255,255,0.5)]'
            : isDark 
            ? 'bg-gradient-to-br from-[#16203D]/85 via-[#0E1529]/82 to-[#0B1020]/88 border border-white/[0.16] shadow-[0_18px_44px_rgba(0,0,0,0.48),inset_0_1.5px_2px_rgba(255,255,255,0.22)]' 
            : 'bg-gradient-to-br from-white/92 via-white/85 to-indigo-50/40 border border-white shadow-[0_16px_38px_rgba(99,102,241,0.10),inset_0_2px_3px_rgba(255,255,255,1)]'
        }`}>
          {/* Admin Workspace Shortcut (Owner & Admins only) */}
          {(userRole === 'owner' || userRole === 'admin') && onOpenAdminWorkspace && (
            <>
              <button
                type="button"
                onClick={onOpenAdminWorkspace}
                className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 shadow-sm ${
                    userRole === 'owner'
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                        : 'bg-amber-50 text-amber-600'
                      : isDark
                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/30'
                      : 'bg-indigo-50 text-indigo-600'
                  }`}>
                    <Layout size={18} />
                  </div>
                  <div className="min-w-0">
                    <span className={`font-bold text-sm flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                      Open Admin Workspace
                      <span className={`text-[9px] px-2 py-0.5 rounded-full font-black ${
                        userRole === 'owner'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                          : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/35'
                      }`}>
                        {userRole === 'owner' ? 'OWNER' : 'ADMIN'}
                      </span>
                    </span>
                    <span className="text-xs text-gray-400 block truncate">
                      {userRole === 'owner'
                        ? 'Manage users, VIP upgrades, modules & sub-sections'
                        : 'Edit Home Page modules & sub-sections'}
                    </span>
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-400 transition-colors shrink-0 ml-2" />
              </button>
              <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>
            </>
          )}

          {/* Dedicated Owner-Only /user Live User Directory Shortcut */}
          {userRole === 'owner' && onOpenUserAdmin && (
            <>
              <button
                type="button"
                onClick={onOpenUserAdmin}
                className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 shadow-sm ${
                    isDark
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                      : 'bg-cyan-50 text-cyan-600'
                  }`}>
                    <Users size={18} />
                  </div>
                  <div className="min-w-0">
                    <span className={`font-bold text-sm flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                      User Directory (/user)
                      <span className="text-[9px] px-2 py-0.5 rounded-full font-black bg-amber-500/20 text-amber-300 border border-amber-400/35">
                        OWNER ONLY
                      </span>
                    </span>
                    <span className="text-xs text-gray-400 block truncate">
                      Live registered accounts, VIP upgrades &amp; CSV export
                    </span>
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-cyan-400 transition-colors shrink-0 ml-2" />
              </button>
              <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>
            </>
          )}

          {/* Ultra-Lite Phone Mode & Doomloading Toggle */}
          {onToggleUltraLite && (
            <>
              <div
                onClick={onToggleUltraLite}
                className={`w-full flex items-center justify-between p-4.5 cursor-pointer transition-colors ${
                  isUltraLite
                    ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-transform shadow-sm ${
                    isUltraLite
                      ? 'bg-emerald-500 text-black font-black'
                      : isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/20'
                      : 'bg-emerald-50 text-emerald-600'
                  }`}>
                    <Zap size={18} />
                  </div>
                  <div>
                    <span className={`font-bold text-sm block flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                      {isUltraLite ? 'Ultra-Lite Phone Mode' : 'Flagship Liquid Glass Mode'}
                      <span className={`text-[9px] px-2 py-0.5 rounded-full font-black ${
                        isUltraLite 
                          ? 'bg-emerald-500/25 text-emerald-400 border border-emerald-500/30' 
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                      }`}>
                        {isUltraLite ? 'LITE (120 FPS)' : 'FLAGSHIP PRO'}
                      </span>
                    </span>
                    <span className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                      {isUltraLite
                        ? '0% GPU blur load • High-contrast matte surfaces • Zero lag'
                        : 'Full refractive liquid glass • Caustic optics • 3D ambient orbs'}
                    </span>
                  </div>
                </div>
                <div
                  className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 ${
                    isUltraLite ? 'bg-emerald-500' : 'bg-gray-600'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      isUltraLite ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </div>
              <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>
            </>
          )}

          {/* Glass & Blur Customizer */}
          <button
            onClick={onOpenGlassSettings}
            className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left"
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm ${
                isDark ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/20' : 'bg-cyan-50 text-cyan-600'
              }`}>
                <Sliders size={18} />
              </div>
              <div>
                <span className={`font-bold text-sm block ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Glass & Blur Optics Studio
                </span>
                <span className="text-xs text-gray-400">Fine-tune optical blur, opacity & specular rim</span>
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-cyan-400 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>

          {/* Phone Navigation Clearance (Island Swipe vs 3-Button Nav) */}
          <button
            type="button"
            onClick={() => {
              if (!glassSettings || !onUpdateGlassSettings) {
                onOpenGlassSettings();
                return;
              }
              const currentMode = glassSettings.navBarMode || 'auto';
              const nextMode: NavBarMode =
                currentMode === 'auto' ? 'island-swipe' : currentMode === 'island-swipe' ? 'three-button' : 'auto';
              onUpdateGlassSettings({ ...glassSettings, navBarMode: nextMode });
              if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
                navigator.vibrate(nextMode === 'island-swipe' ? 10 : [6, 12]);
              }
            }}
            className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm ${
                (glassSettings?.navBarMode || 'auto') === 'island-swipe'
                  ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/25'
                  : (glassSettings?.navBarMode || 'auto') === 'three-button'
                  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/25'
                  : isDark
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/20'
                  : 'bg-cyan-50 text-cyan-600'
              }`}>
                <Smartphone size={18} />
              </div>
              <div>
                <span className={`font-bold text-sm block flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Phone Navigation Clearance
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                    (glassSettings?.navBarMode || 'auto') === 'island-swipe'
                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/30'
                      : (glassSettings?.navBarMode || 'auto') === 'three-button'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-400/30'
                      : 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                  }`}>
                    {(glassSettings?.navBarMode || 'auto') === 'island-swipe'
                      ? 'ISLAND SWIPE (20px)'
                      : (glassSettings?.navBarMode || 'auto') === 'three-button'
                      ? '3-BUTTON (56px)'
                      : 'AUTO'}
                  </span>
                </span>
                <span className="text-xs text-gray-400">
                  {(glassSettings?.navBarMode || 'auto') === 'island-swipe'
                    ? 'Decreased 20px gap above swipe pill • Tap to cycle'
                    : (glassSettings?.navBarMode || 'auto') === 'three-button'
                    ? '56px clearance: never overlays buttons • Tap to cycle'
                    : 'Smart dynamic safe-area inset • Tap to cycle'}
                </span>
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-400 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>

          {/* Edit Profile */}
          <button
            onClick={onOpenNameModal}
            className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left"
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm ${
                isDark ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/20' : 'bg-indigo-50 text-indigo-600'
              }`}>
                <UserIcon size={18} />
              </div>
              <div>
                <span className={`font-bold text-sm block ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Change Display Name & Avatar
                </span>
                <span className="text-xs text-gray-400">Choose photo from gallery or enter custom name</span>
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-400 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>

          {/* Refresh Site (Reload and sync fresh state) */}
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                if ('navigator' in window && navigator.vibrate) {
                  navigator.vibrate(25);
                }
                window.location.reload();
              }
            }}
            className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm ${
                isDark ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/20' : 'bg-indigo-50 text-indigo-600'
              }`}>
                <RotateCw size={18} className="group-hover:rotate-180 transition-transform duration-500" />
              </div>
              <div>
                <span className={`font-bold text-sm block ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Refresh Site
                </span>
                <span className="text-xs text-gray-400">Reload application & sync fresh data</span>
              </div>
            </div>
            <span className={`text-[11px] font-bold px-3 py-1 rounded-full ${
              isDark 
                ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 group-hover:bg-indigo-500/25' 
                : 'bg-indigo-50 text-indigo-600 border border-indigo-100 group-hover:bg-indigo-100'
            } transition-colors flex items-center gap-1`}>
              <RotateCw size={12} className="group-hover:rotate-180 transition-transform duration-500" /> Reload
            </span>
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>

          {/* Cloud Firestore Status */}
          <div className="p-4.5 flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm ${
                isDark ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/20' : 'bg-emerald-50 text-emerald-600'
              }`}>
                <Shield size={18} />
              </div>
              <div>
                <span className={`font-bold text-sm block flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Cloud Firestore Real-Time Sync
                </span>
                <span className="text-xs text-gray-400">Database connected & synchronized</span>
              </div>
            </div>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              ACTIVE
            </span>
          </div>

          {onOpenSuperProfile && (userRole === 'owner' || isSuperActive) && (
            <>
              <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>
              <button
                type="button"
                onClick={onOpenSuperProfile}
                className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 shadow-sm ${
                    isSuperActive
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : isDark
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                      : 'bg-amber-50 text-amber-600'
                  }`}>
                    {isSuperActive ? <ShieldCheck size={18} /> : <Sparkles size={18} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-bold text-sm ${isDark ? 'text-white' : 'text-gray-900'}`}>
                        Super Profile
                      </span>
                      <span className={`text-[9.5px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        isSuperActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : isDark
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-amber-100 text-amber-700'
                      }`}>
                        {isSuperActive ? 'READY' : 'ONE-TIME SETUP'}
                      </span>
                      {isSuperActive && unreadChatCount > 0 && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white shadow-sm">
                          {unreadChatCount} NEW
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 block truncate">
                      {isSuperActive
                        ? 'Private 1-on-1 Firestore chat unlocked (Admins)'
                        : 'Verify Owner ID & Password once on this device'}
                    </span>
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-emerald-400 transition-colors shrink-0 ml-2" />
              </button>
            </>
          )}

          {onOpenTeamChatAccess && (userRole === 'admin' || isTeamChatActive) && (
            <>
              <div className={`h-[1px] w-full ${isDark ? 'bg-white/5' : 'bg-gray-100'}`}></div>
              <button
                type="button"
                onClick={onOpenTeamChatAccess}
                className="w-full flex items-center justify-between p-4.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 shadow-sm ${
                    isTeamChatActive
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : isDark
                      ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/25'
                      : 'bg-indigo-50 text-indigo-600'
                  }`}>
                    {isTeamChatActive ? <ShieldCheck size={18} /> : <Users size={18} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-bold text-sm ${isDark ? 'text-white' : 'text-gray-900'}`}>
                        Admin Direct Chat
                      </span>
                      <span className={`text-[9.5px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        isTeamChatActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : isDark
                          ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}>
                        {isTeamChatActive ? 'ACTIVE' : 'ONE-TIME SETUP'}
                      </span>
                      {isTeamChatActive && !isSuperActive && unreadChatCount > 0 && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white shadow-sm">
                          {unreadChatCount} NEW
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 block truncate">
                      {isTeamChatActive && teamChatAccess
                        ? `Verified as ${teamChatAccess.name} (@${teamChatAccess.userId}) · Contact Owner`
                        : 'Listed admins verify ID once to chat with Owner'}
                    </span>
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-400 transition-colors shrink-0 ml-2" />
              </button>
            </>
          )}

        </div>
      </div>
      
      {/* Sign Out Action */}
      <div className="pt-2">
        <button
          type="button"
          onClick={onSignOut || onOpenNameModal}
          className="w-full flex items-center justify-center gap-2 p-4 rounded-[1.75rem] bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold active:scale-[0.98] transition-all text-xs border border-rose-500/20 liquid-glass-surface cursor-pointer"
        >
          <LogOut size={16} />
          {onSignOut ? 'Sign Out' : 'Reset Profile Details'}
        </button>
      </div>
    </main>
  );
});

ProfileTab.displayName = 'ProfileTab';



