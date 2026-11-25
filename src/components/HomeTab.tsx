import React, { useState, useMemo } from 'react';
import {
  Sparkles, Zap, Bot, Book, PlaySquare, GraduationCap,
  Globe, Video, Film, Tv, Tag, Music, MessageCircle,
  HelpCircle, Lock
} from 'lucide-react';
import { AppModule, AppRole, GlassSettings, OwnerConfig, ThemeId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { ModuleSubSectionsModal } from './ModuleSubSectionsModal';
import { useParallaxGpuCleanup } from '../utils/gpuLayerManager';
import { sanitizeUrl } from '../utils/security';

interface HomeTabProps {
  modules: AppModule[];
  ownerConfig: OwnerConfig;
  isDark: boolean;
  themeId?: ThemeId;
  isUltraLite?: boolean;
  glassSettings?: GlassSettings;
  userRole?: AppRole;
  canUseDirectChat?: boolean;
  onOpenDirectChat?: (module: AppModule) => void;
  onTrackAction?: (label: string) => void;
  unreadChatCount?: number;
}

const isChatModuleItem = (mod: AppModule): boolean =>
  mod.id === 1 ||
  mod.iconName === 'MessageCircle' ||
  mod.name.toLowerCase().includes('direct chat');

// Icon mapper helper
const getIconComponent = (iconName?: string) => {
  switch (iconName) {
    case 'Bot': return Bot;
    case 'Book': return Book;
    case 'PlaySquare': return PlaySquare;
    case 'GraduationCap': return GraduationCap;
    case 'Globe': return Globe;
    case 'Video': return Video;
    case 'Film': return Film;
    case 'Tv': return Tv;
    case 'Tag': return Tag;
    case 'Music': return Music;
    case 'MessageCircle': return MessageCircle;
    case 'Sparkles': return Sparkles;
    default: return HelpCircle;
  }
};

export const HomeTab: React.FC<HomeTabProps> = React.memo(({
  modules,
  ownerConfig,
  isDark,
  themeId,
  isUltraLite = false,
  glassSettings,
  userRole = 'user',
  canUseDirectChat = false,
  onOpenDirectChat,
  onTrackAction,
  unreadChatCount = 0,
}) => {
  // Guaranteed GPU Layer release on unmount to prevent VRAM memory leaks on low-end devices
  useParallaxGpuCleanup('.parallax-float-hero, .parallax-float-card, .parallax-float-badge', !isUltraLite);

  const visibleModules = useMemo(
    () =>
      userRole === 'user'
        ? modules.filter((m) => !isChatModuleItem(m) && m.normalUserVisible === true)
        : canUseDirectChat
        ? modules
        : modules.filter((m) => !isChatModuleItem(m)),
    [modules, userRole, canUseDirectChat]
  );

  const [selectedModuleId, setSelectedModuleId] = useState<number | null>(null);
  const selectedModule = selectedModuleId !== null
    ? visibleModules.find((m) => m.id === selectedModuleId) || null
    : null;

  const isFullOfGlass = themeId === 'full-of-glass';

  return (
    <main className="px-5 mt-3 space-y-7 pb-48 animate-in fade-in zoom-in-95 duration-300 relative z-10">
      {/* Welcome Card - Luxury Liquid Glass Hero */}
      <div className={`relative overflow-hidden rounded-[2rem] p-6 liquid-glass-surface liquid-specular-rim parallax-float-hero animate-card-spring ${
        isFullOfGlass
          ? 'bg-gradient-to-br from-white/[0.15] via-cyan-300/[0.06] to-white/[0.04] border border-white/45 shadow-[0_22px_54px_rgba(6,182,212,0.22),inset_0_2px_3px_rgba(255,255,255,0.6),inset_0_-1.5px_2px_rgba(103,232,249,0.2)]'
          : isDark 
          ? 'bg-gradient-to-br from-[#16203D]/85 via-[#0E1529]/82 to-[#0B1020]/88 border border-white/[0.16] shadow-[0_20px_48px_rgba(0,0,0,0.52),0_0_28px_rgba(99,102,241,0.14),inset_0_1.5px_2.5px_rgba(255,255,255,0.26),inset_0_-1px_2px_rgba(99,102,241,0.15)]' 
          : 'bg-gradient-to-br from-white/90 via-indigo-50/40 to-white/80 border border-white shadow-[0_18px_42px_rgba(99,102,241,0.12),inset_0_2px_3px_rgba(255,255,255,1)]'
      }`}>
        {/* Top Specular Glass Rim Crescent */}
        <div
          className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent pointer-events-none z-10"
          aria-hidden="true"
        />

        {/* Ambient refractive glows (Zero-blur radial gradients for 120fps mobile rendering on all phones) */}
        <div
          className="absolute -top-12 -right-12 w-52 h-52 rounded-full pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(99, 102, 241, 0.28) 0%, rgba(168, 85, 247, 0.14) 48%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-12 -left-12 w-52 h-52 rounded-full pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(6, 182, 212, 0.22) 0%, rgba(99, 102, 241, 0.10) 48%, transparent 72%)',
          }}
        />

        <div className="relative z-10">
          <div className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[10px] font-extrabold tracking-wider mb-4 liquid-glass-surface parallax-float-badge ${
            isDark 
              ? 'bg-gradient-to-r from-indigo-500/25 via-purple-500/20 to-cyan-500/20 text-indigo-200 border border-white/20 shadow-[0_4px_16px_rgba(99,102,241,0.28),inset_0_1px_1.5px_rgba(255,255,255,0.35)]' 
              : 'bg-indigo-50/95 text-indigo-600 border border-indigo-200/90 shadow-sm'
          }`}>
            <Sparkles size={13} className="fill-current opacity-90 text-cyan-300" /> WELCOME BACK
          </div>

          <div className="relative pl-2">
            <span className={`absolute -left-2 -top-2 text-4xl font-serif leading-none select-none opacity-50 ${isDark ? 'text-indigo-400' : 'text-indigo-400'}`}>"</span>
            <blockquote className={`text-[16px] font-semibold leading-[1.55] indent-3 tracking-tight ${isDark ? 'text-white/95' : 'text-gray-800'}`}>
              {ownerConfig.quote}
            </blockquote>
          </div>
          
          <div className={`mt-4 text-right text-xs font-extrabold tracking-wide ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
            — {ownerConfig.quoteAuthor}
          </div>
        </div>
      </div>

      {/* Modules Grid */}
      <div>
        <div className="flex items-center justify-between mb-4 px-1">
          <h2 className="text-xs font-extrabold tracking-[0.16em] uppercase text-gray-400 dark:text-gray-300/80">
            {userRole === 'user' ? 'Available Modules' : 'All Modules'}
          </h2>
          <span className={`text-xs font-bold flex items-center gap-1 px-3 py-1 rounded-full liquid-glass-surface ${
            isDark 
              ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 shadow-[0_4px_12px_rgba(99,102,241,0.2),inset_0_1px_1px_rgba(255,255,255,0.25)]' 
              : 'bg-indigo-50 text-indigo-600 border border-indigo-200/80 shadow-xs'
          }`}>
            Active ({visibleModules.length}) <Zap size={13} className="fill-current text-amber-400" />
          </span>
        </div>

        {visibleModules.length === 0 ? (
          <div className={`rounded-[2rem] p-8 text-center border border-dashed liquid-glass-surface ${
            isDark
              ? 'bg-[#121A30]/70 border-white/15 text-gray-300'
              : 'bg-white/85 border-gray-200 text-gray-600'
          }`}>
            <div className={`w-14 h-14 rounded-2xl mx-auto mb-3.5 flex items-center justify-center ${
              isDark
                ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/25'
                : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
            }`}>
              <Lock size={24} />
            </div>
            <h3 className={`text-sm font-extrabold mb-1.5 ${isDark ? 'text-white' : 'text-gray-900'}`}>
              No Modules Assigned Yet
            </h3>
            <p className="text-xs opacity-80 max-w-xs mx-auto leading-relaxed">
              {userRole === 'user'
                ? 'Normal User accounts only see modules enabled by the Owner. Ask the Owner to unlock modules or upgrade your account to VIP.'
                : 'No active modules have been added yet.'}
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-2 gap-3.5">
          {visibleModules.map((mod, index) => {
            const IconComp = getIconComponent(mod.iconName);
            const parallaxClass = index % 2 === 0 ? 'parallax-float-card' : 'parallax-float-card-alt';
            const staggerDelay = `${Math.min(index * 45, 270)}ms`;
            
            const isChatModule = isChatModuleItem(mod);
            const subSections = Array.isArray(mod.subSections) ? mod.subSections : [];
            const hasSubSections = subSections.length > 0;

            const innerContent = (
              <>
                {/* Top Crystalline Specular Highlight Line */}
                <div
                  className="absolute top-0 inset-x-5 h-[1px] bg-gradient-to-r from-transparent via-white/65 to-transparent pointer-events-none z-10"
                  aria-hidden="true"
                />
                {/* Subtle Corner Refractive Glow */}
                <div
                  className="absolute -top-10 -right-10 w-28 h-28 rounded-full pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity duration-300"
                  style={{
                    background: isDark
                      ? 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, transparent 70%)'
                      : 'radial-gradient(circle, rgba(99, 102, 241, 0.14) 0%, transparent 70%)',
                  }}
                  aria-hidden="true"
                />

                <div className="flex items-start justify-between mb-3.5 relative z-10">
                  {mod.imageUrl ? (
                    <div className="relative w-14 h-14 rounded-2xl p-[1.5px] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 shadow-[0_10px_22px_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.16)] parallax-float-photo">
                      {/* Crystalline Glass Outer Bezel Rim */}
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/85 via-white/30 to-white/10 dark:from-white/55 dark:via-white/15 dark:to-white/5 pointer-events-none" />
                      
                      {/* Photo inner container */}
                      <div className="relative w-full h-full rounded-[14px] overflow-hidden bg-black/10">
                        <ImageWithFallback
                          src={mod.imageUrl}
                          alt={mod.name}
                          fallbackText={mod.name}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />
                        {/* Specular gloss sheen along top corner */}
                        <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                      </div>
                    </div>
                  ) : (
                    <div className="relative w-14 h-14 rounded-2xl p-[1.5px] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 shadow-[0_10px_22px_rgba(0,0,0,0.28)] parallax-float-photo">
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/85 via-white/30 to-white/10 dark:from-white/55 dark:via-white/15 dark:to-white/5 pointer-events-none" />
                      <div className={`relative w-full h-full rounded-[14px] flex items-center justify-center ${mod.iconBg || 'bg-indigo-500 text-white'} shadow-[inset_0_2px_4px_rgba(255,255,255,0.45)]`}>
                        <IconComp size={24} strokeWidth={1.9} />
                        <div className="absolute top-0 inset-x-0 h-1/2 rounded-t-[14px] bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col items-end gap-1">
                    <span className={`px-2.5 py-0.5 rounded-lg text-[9px] font-extrabold tracking-wider text-white shadow-[0_4px_10px_rgba(0,0,0,0.25),inset_0_1px_1px_rgba(255,255,255,0.45)] liquid-specular-rim parallax-float-badge ${mod.tagBg || 'bg-indigo-600'}`}>
                      {mod.tag}
                    </span>
                    {isChatModule && !canUseDirectChat && (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/35">
                        ADMINS ONLY
                      </span>
                    )}
                    {isChatModule && canUseDirectChat && unreadChatCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-500 text-white shadow-[0_4px_12px_rgba(244,63,94,0.45)] animate-pulse">
                        {unreadChatCount > 99 ? '99+' : unreadChatCount} NEW
                      </span>
                    )}
                  </div>
                </div>
                
                <h3 className={`font-extrabold text-[15px] mb-1 leading-snug tracking-tight relative z-10 transition-colors ${
                  isDark ? 'text-white group-hover:text-cyan-200' : 'text-gray-900 group-hover:text-indigo-600'
                }`}>
                  {mod.name.split('\n').map((line, i) => (
                    <React.Fragment key={i}>
                      {line}
                      {i < mod.name.split('\n').length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </h3>
                
                <p className={`text-[11.5px] font-medium leading-relaxed line-clamp-2 relative z-10 ${
                  isDark ? 'text-gray-300/85' : 'text-gray-600'
                }`}>
                  {mod.desc.split('\n').map((line, i) => (
                    <React.Fragment key={i}>
                      {line}
                      {i < mod.desc.split('\n').length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </p>
              </>
            );

            const cardClassName = `perf-card w-full text-left group block p-4 rounded-[1.75rem] relative overflow-hidden hover:-translate-y-1 spring-interactive animate-card-spring liquid-glass-surface liquid-specular-rim ${parallaxClass} ${
              isFullOfGlass
                ? 'bg-gradient-to-br from-white/[0.14] via-white/[0.07] to-cyan-300/[0.04] border border-white/40 hover:border-cyan-300/70 hover:bg-white/[0.18] shadow-[0_14px_34px_rgba(0,0,0,0.38),inset_0_1.5px_2.5px_rgba(255,255,255,0.5)] hover:shadow-[0_22px_48px_rgba(6,182,212,0.26),inset_0_2px_3px_rgba(255,255,255,0.65)]'
                : isDark
                ? 'bg-gradient-to-br from-[#16203D]/82 via-[#0F172C]/80 to-[#0B1120]/86 border border-white/[0.15] hover:border-indigo-400/55 hover:from-[#1B274B]/90 hover:to-[#111932]/90 shadow-[0_14px_34px_rgba(0,0,0,0.46),inset_0_1.5px_2px_rgba(255,255,255,0.22),inset_0_-1px_2px_rgba(99,102,241,0.12)] hover:shadow-[0_22px_48px_rgba(0,0,0,0.65),0_0_24px_rgba(99,102,241,0.26),inset_0_2px_3px_rgba(255,255,255,0.32)]'
                : 'bg-gradient-to-br from-white/92 via-white/82 to-indigo-50/50 border border-white hover:border-indigo-300/80 hover:bg-white/95 shadow-[0_14px_32px_rgba(99,102,241,0.10),inset_0_2px_3px_rgba(255,255,255,1)] hover:shadow-[0_20px_42px_rgba(99,102,241,0.18)]'
            }`;

            // If the module has sub-sections (or has no direct link and isn't Direct Chat), open the Full-Screen Sub-Sections view
            if (hasSubSections || (!mod.url && !isChatModule)) {
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    onTrackAction?.(`Opened ${mod.name.replace(/\n/g, ' ')}`);
                    setSelectedModuleId(mod.id);
                  }}
                  style={{ animationDelay: staggerDelay }}
                  className={cardClassName}
                >
                  {innerContent}
                </button>
              );
            }

            // Direct Chat module with 0 sub-sections -> open Direct Chat directly
            if (isChatModule && !mod.url) {
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    onTrackAction?.('Opened Direct Chat');
                    onOpenDirectChat?.(mod);
                  }}
                  style={{ animationDelay: staggerDelay }}
                  className={cardClassName}
                >
                  {innerContent}
                </button>
              );
            }

            // Module with only one link (0 sub-sections + safe mod.url) -> directly open link
            const safeHref = sanitizeUrl(mod.url);
            return (
              <a
                key={mod.id}
                href={safeHref || '#'}
                target={safeHref ? '_blank' : undefined}
                rel={safeHref ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  if (!safeHref) {
                    e.preventDefault();
                  } else {
                    onTrackAction?.(`Visited ${mod.name.replace(/\n/g, ' ')}`);
                  }
                }}
                style={{ animationDelay: staggerDelay }}
                className={cardClassName}
              >
                {innerContent}
              </a>
            );
          })}
        </div>
        )}
      </div>

      {/* Doomloaded Full-Screen Module Sub-Sections View (Unmounted with 0 RAM/DOM overhead until a module is clicked) */}
      {selectedModule && (
        <ModuleSubSectionsModal
          module={selectedModule}
          onClose={() => setSelectedModuleId(null)}
          onOpenDirectChat={onOpenDirectChat}
          canUseDirectChat={canUseDirectChat}
          userRole={userRole}
          isDark={isDark}
          themeId={themeId}
          glassSettings={glassSettings}
        />
      )}
    </main>
  );
});

HomeTab.displayName = 'HomeTab';

