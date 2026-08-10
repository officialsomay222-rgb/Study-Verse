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
    <main className="px-5 mt-4 space-y-8 pb-32 animate-in fade-in zoom-in-95 duration-300">
      {/* Welcome Card */}
      <div className={`relative overflow-hidden rounded-[1.75rem] p-6 ${
        isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white shadow-md border border-gray-100'
      }`}>
        {/* Subtle gradient glowing orbs in background */}
        {isDark && (
          <>
            <div className="absolute top-[-20%] right-[-10%] w-48 h-48 bg-indigo-500/10 rounded-full blur-[40px] pointer-events-none"></div>
            <div className="absolute bottom-[-20%] left-[-10%] w-48 h-48 bg-purple-500/10 rounded-full blur-[40px] pointer-events-none"></div>
          </>
        )}

        <div className="relative z-10">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-extrabold tracking-wide mb-5 ${
            isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'
          }`}>
            <Sparkles size={14} className="fill-current opacity-70" /> WELCOME BACK
          </div>

          <div className="relative">
            <span className={`absolute -left-2 -top-1 text-4xl font-serif leading-none ${isDark ? 'text-gray-700' : 'text-gray-300'}`}>"</span>
            <blockquote className={`text-[17px] font-semibold leading-[1.4] indent-3 tracking-tight ${isDark ? 'text-gray-100' : 'text-gray-800'}`}>
              {ownerConfig.quote}
            </blockquote>
          </div>
          
          <div className={`mt-4 text-right text-sm font-semibold ${isDark ? 'text-[#7B85FE]' : 'text-indigo-600'}`}>
            — {ownerConfig.quoteAuthor}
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
            View All ({modules.length}) <Zap size={14} className="fill-current" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {modules.map((mod) => {
            const IconComp = getIconComponent(mod.iconName);
            
            const isAIModule = mod.name.toLowerCase().includes('ai') || mod.id === 1;
            
            const innerContent = (
              <>
                <div className="flex items-start justify-between mb-4">
                  {mod.imageUrl ? (
                    <div className="w-14 h-14 rounded-2xl overflow-hidden shadow-inner shrink-0">
                      <ImageWithFallback
                        src={mod.imageUrl}
                        alt={mod.name}
                        fallbackText={mod.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-inner transition-transform group-hover:scale-110 ${mod.iconBg || 'bg-indigo-500 text-white'}`}>
                      <IconComp size={28} strokeWidth={1.5} />
                    </div>
                  )}
                  <span className={`px-2.5 py-1 rounded-md text-[9px] font-extrabold tracking-wider text-white shadow-sm ${mod.tagBg || 'bg-indigo-600'}`}>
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
              </>
            );

            const className = `w-full text-left group block p-4 rounded-[1.5rem] relative overflow-hidden transition-all duration-300 hover:-translate-y-1 active:scale-95 ${
              isDark
                ? 'bg-[#111623] border border-[#1C2235] hover:bg-[#161C2C] hover:border-[#2A3441] shadow-lg shadow-black/20 hover:shadow-indigo-500/10'
                : 'bg-white border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-100'
            }`;

            if (isAIModule && !mod.url) {
              return (
                <button
                  key={mod.id}
                  onClick={() => onOpenAIChat?.(mod)}
                  className={className}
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
                className={className}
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
