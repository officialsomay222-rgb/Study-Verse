import React from 'react';
import {
  Sparkles, Zap, Bot, Book, PlaySquare, GraduationCap,
  Globe, Video, Film, Tv, Tag, Music, MessageCircle,
  HelpCircle
} from 'lucide-react';
import { AppModule, OwnerConfig, ThemeId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { useParallaxGpuCleanup } from '../utils/gpuLayerManager';

interface HomeTabProps {
  modules: AppModule[];
  ownerConfig: OwnerConfig;
  isDark: boolean;
  themeId?: ThemeId;
  isUltraLite?: boolean;
  onOpenAIChat?: (module: AppModule) => void;
}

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

export const HomeTab: React.FC<HomeTabProps> = ({
  modules,
  ownerConfig,
  isDark,
  themeId,
  isUltraLite = false,
  onOpenAIChat,
}) => {
  // Guaranteed GPU Layer release on unmount to prevent VRAM memory leaks on low-end devices
  useParallaxGpuCleanup('.parallax-float-hero, .parallax-float-card, .parallax-float-badge', !isUltraLite);

  const isFullOfGlass = themeId === 'full-of-glass';

  return (
    <main className="px-5 mt-3 space-y-7 pb-36 animate-in fade-in zoom-in-95 duration-300 relative z-10">
      {/* Welcome Card - Clean & Refined */}
      <div className={`relative overflow-hidden rounded-[2rem] p-6 liquid-glass-surface liquid-specular-rim parallax-float-hero transition-all duration-300 ${
        isFullOfGlass
          ? 'bg-white/[0.09] border border-white/35 shadow-[0_20px_50px_rgba(6,182,212,0.18),inset_0_1.5px_2px_rgba(255,255,255,0.45)]'
          : isDark 
          ? 'bg-[#0D1324]/70 border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.18)]' 
          : 'bg-white/75 border border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.95)]'
      }`}>
        {/* Subtle ambient accent glows */}
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full blur-[40px] pointer-events-none bg-gradient-to-br from-indigo-500/20 via-purple-500/20 to-transparent"></div>
        <div className="absolute -bottom-12 -left-12 w-44 h-44 rounded-full blur-[40px] pointer-events-none bg-gradient-to-tr from-cyan-500/15 via-indigo-500/10 to-transparent"></div>

        <div className="relative z-10">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-extrabold tracking-wider mb-4 liquid-glass-surface parallax-float-badge ${
            isDark 
              ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 shadow-[0_0_12px_rgba(99,102,241,0.2)]' 
              : 'bg-indigo-50/90 text-indigo-600 border border-indigo-200/80 shadow-sm'
          }`}>
            <Sparkles size={13} className="fill-current opacity-80" /> WELCOME BACK
          </div>

          <div className="relative pl-2">
            <span className={`absolute -left-2 -top-2 text-4xl font-serif leading-none select-none opacity-40 ${isDark ? 'text-indigo-400' : 'text-indigo-300'}`}>"</span>
            <blockquote className={`text-[16px] font-medium leading-[1.5] indent-3 tracking-tight ${isDark ? 'text-gray-100' : 'text-gray-800'}`}>
              {ownerConfig.quote}
            </blockquote>
          </div>
          
          <div className={`mt-4 text-right text-xs font-bold tracking-wide ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
            — {ownerConfig.quoteAuthor}
          </div>
        </div>
      </div>

      {/* Modules Grid */}
      <div>
        <div className="flex items-center justify-between mb-4 px-1">
          <h2 className="text-xs font-extrabold tracking-[0.16em] uppercase text-gray-400 dark:text-gray-400">
            All Modules
          </h2>
          <span className={`text-xs font-bold flex items-center gap-1 px-2.5 py-1 rounded-full liquid-glass-surface ${
            isDark 
              ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20' 
              : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
          }`}>
            Active ({modules.length}) <Zap size={13} className="fill-current" />
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {modules.map((mod, index) => {
            const IconComp = getIconComponent(mod.iconName);
            const isAIModule = mod.name.toLowerCase().includes('ai') || mod.id === 1;
            const parallaxClass = index % 2 === 0 ? 'parallax-float-card' : 'parallax-float-card-alt';
            
            const innerContent = (
              <>
                <div className="flex items-start justify-between mb-3.5 relative z-10">
                  {mod.imageUrl ? (
                    <div className="relative w-14 h-14 rounded-2xl p-[1.5px] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 shadow-[0_8px_18px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.12)] parallax-float-photo">
                      {/* Crystalline Glass Outer Bezel Rim */}
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/70 via-white/20 to-white/5 dark:from-white/35 dark:via-white/10 dark:to-transparent pointer-events-none" />
                      
                      {/* Photo inner container */}
                      <div className="relative w-full h-full rounded-[14px] overflow-hidden bg-black/10">
                        <ImageWithFallback
                          src={mod.imageUrl}
                          alt={mod.name}
                          fallbackText={mod.name}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />
                        {/* Specular gloss sheen along top corner */}
                        <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent pointer-events-none" />
                      </div>
                    </div>
                  ) : (
                    <div className="relative w-14 h-14 rounded-2xl p-[1.5px] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 shadow-[0_8px_18px_rgba(0,0,0,0.22)] parallax-float-photo">
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/70 via-white/20 to-white/5 dark:from-white/35 dark:via-white/10 dark:to-transparent pointer-events-none" />
                      <div className={`relative w-full h-full rounded-[14px] flex items-center justify-center ${mod.iconBg || 'bg-indigo-500 text-white'} shadow-inner`}>
                        <IconComp size={24} strokeWidth={1.8} />
                        <div className="absolute top-0 inset-x-0 h-1/2 rounded-t-[14px] bg-gradient-to-b from-white/20 to-transparent pointer-events-none" />
                      </div>
                    </div>
                  )}
                  <span className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold tracking-wider text-white shadow-sm liquid-specular-rim parallax-float-badge ${mod.tagBg || 'bg-indigo-600'}`}>
                    {mod.tag}
                  </span>
                </div>
                
                <h3 className={`font-bold text-[15px] mb-1 leading-snug tracking-tight relative z-10 transition-colors ${
                  isDark ? 'text-white group-hover:text-indigo-300' : 'text-gray-900 group-hover:text-indigo-600'
                }`}>
                  {mod.name.split('\n').map((line, i) => (
                    <React.Fragment key={i}>
                      {line}
                      {i < mod.name.split('\n').length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </h3>
                
                <p className={`text-[11.5px] font-medium leading-relaxed line-clamp-2 relative z-10 ${
                  isDark ? 'text-gray-400' : 'text-gray-600'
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

            const cardClassName = `w-full text-left group block p-4 rounded-[1.75rem] relative overflow-hidden transition-all duration-300 hover:-translate-y-1.5 active:scale-[0.98] liquid-glass-surface liquid-specular-rim ${parallaxClass} ${
              isFullOfGlass
                ? 'bg-white/[0.08] border border-white/25 hover:border-cyan-300/50 hover:bg-white/[0.12] shadow-[0_12px_32px_rgba(0,0,0,0.35),inset_0_1px_1.5px_rgba(255,255,255,0.35)] hover:shadow-[0_20px_45px_rgba(6,182,212,0.22),inset_0_1.5px_2px_rgba(255,255,255,0.45)]'
                : isDark
                ? 'bg-[#0D1324]/70 border border-white/10 hover:border-indigo-400/40 hover:bg-[#121A30]/80 shadow-[0_12px_32px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.14)] hover:shadow-[0_20px_45px_rgba(0,0,0,0.6),0_0_24px_rgba(99,102,241,0.22),inset_0_1px_2px_rgba(255,255,255,0.25)]'
                : 'bg-white/75 border border-white/80 hover:border-indigo-300/60 hover:bg-white/90 shadow-[0_12px_28px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_20px_40px_rgba(99,102,241,0.16)]'
            }`;

            if (isAIModule && !mod.url) {
              return (
                <button
                  key={mod.id}
                  onClick={() => onOpenAIChat?.(mod)}
                  className={cardClassName}
                >
                  {innerContent}
                </button>
              );
            }

            return (
              <a
                key={mod.id}
                href={mod.url || '#'}
                target={mod.url ? "_blank" : undefined}
                rel={mod.url ? "noopener noreferrer" : undefined}
                className={cardClassName}
              >
                {innerContent}
              </a>
            );
          })}
        </div>
      </div>
    </main>
  );
};
