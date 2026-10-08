import React from 'react';
import {
  Sparkles, Zap, Bot, Book, PlaySquare, GraduationCap,
  Globe, Video, Film, Tv, Tag, Music, MessageCircle,
  HelpCircle
} from 'lucide-react';
import { AppModule, OwnerConfig } from '../types';
import { ImageWithFallback } from './ImageWithFallback';

interface HomeTabProps {
  modules: AppModule[];
  ownerConfig: OwnerConfig;
  isDark: boolean;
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
  onOpenAIChat,
}) => {
  return (
    <main className="px-5 mt-3 space-y-7 pb-32 animate-in fade-in zoom-in-95 duration-300 relative z-10">
      {/* Liquid Glass Welcome Card */}
      <div className={`relative overflow-hidden rounded-[2rem] p-6 liquid-glass-surface liquid-specular-rim transition-all duration-300 ${
        isDark 
          ? 'bg-[#0D1324]/70 border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.18)]' 
          : 'bg-white/75 border border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.95)]'
      }`}>
        {/* Internal refractive liquid flare */}
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full blur-[40px] pointer-events-none bg-gradient-to-br from-indigo-500/20 via-purple-500/20 to-transparent"></div>
        <div className="absolute -bottom-12 -left-12 w-44 h-44 rounded-full blur-[40px] pointer-events-none bg-gradient-to-tr from-cyan-500/15 via-indigo-500/10 to-transparent"></div>

        <div className="relative z-10">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-extrabold tracking-wider mb-4 liquid-glass-surface ${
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

      {/* Liquid Glass Ideathon Banner */}
      <div className={`rounded-[2rem] overflow-hidden relative w-full liquid-glass-surface liquid-specular-rim transition-all duration-300 ${
        isDark 
          ? 'bg-[#0B101E]/80 border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.18)]' 
          : 'bg-white/80 border border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.1),inset_0_1px_2px_rgba(255,255,255,0.95)]'
      }`}>
        <div className="relative overflow-hidden group">
          <img 
            src="/ideathon-image.jpg" 
            alt="Ideathon Promotional Banner" 
            className="w-full h-auto object-cover min-h-[150px] max-h-[220px] transition-transform duration-500 group-hover:scale-105" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 flex flex-col justify-between p-4.5 pointer-events-none">
            <div className="flex justify-between items-start">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider text-white liquid-glass-surface bg-white/15 backdrop-blur-md border border-white/30 shadow-md">
                <Sparkles size={11} className="text-amber-300 fill-amber-300" /> IDEATHON
              </span>
            </div>
            <div>
              <span className="text-white font-extrabold text-base tracking-tight drop-shadow-md block">Join the Ideathon 2026</span>
              <span className="text-white/85 text-xs font-medium mt-0.5 drop-shadow block">Participate and showcase your skills to win awards!</span>
            </div>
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
          {modules.map((mod) => {
            const IconComp = getIconComponent(mod.iconName);
            const isAIModule = mod.name.toLowerCase().includes('ai') || mod.id === 1;
            
            const innerContent = (
              <>
                <div className="flex items-start justify-between mb-3.5 relative z-10">
                  {mod.imageUrl ? (
                    <div className="w-13 h-13 rounded-2xl overflow-hidden shrink-0 border border-white/20 dark:border-white/10 shadow-md">
                      <ImageWithFallback
                        src={mod.imageUrl}
                        alt={mod.name}
                        fallbackText={mod.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                  ) : (
                    <div className={`w-13 h-13 rounded-2xl flex items-center justify-center shadow-md transition-transform duration-300 group-hover:scale-105 ${mod.iconBg || 'bg-indigo-500 text-white'}`}>
                      <IconComp size={26} strokeWidth={1.8} />
                    </div>
                  )}
                  <span className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold tracking-wider text-white shadow-sm liquid-specular-rim ${mod.tagBg || 'bg-indigo-600'}`}>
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
                
                <p className="text-[11.5px] text-gray-400 font-medium leading-relaxed line-clamp-2 relative z-10">
                  {mod.desc.split('\n').map((line, i) => (
                    <React.Fragment key={i}>
                      {line}
                      {i < mod.desc.split('\n').length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </p>
              </>
            );

            const cardClassName = `w-full text-left group block p-4 rounded-[1.75rem] relative overflow-hidden transition-all duration-300 hover:-translate-y-1.5 active:scale-[0.98] liquid-glass-surface liquid-specular-rim ${
              isDark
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
