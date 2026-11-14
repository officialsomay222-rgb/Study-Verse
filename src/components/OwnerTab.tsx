import React from 'react';
import { Crown, MessageSquare, Send } from 'lucide-react';
import { OwnerConfig, ThemeId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { useParallaxGpuCleanup } from '../utils/gpuLayerManager';

interface OwnerTabProps {
  ownerConfig: OwnerConfig;
  isDark: boolean;
  themeId?: ThemeId;
  canUseDirectChat?: boolean;
  onContactOwner?: () => void;
  onOpenTeamChatAuth?: () => void;
  onExploreModules?: () => void;
}

export const OwnerTab: React.FC<OwnerTabProps> = ({
  ownerConfig,
  isDark,
  themeId,
  canUseDirectChat = true,
  onContactOwner,
  onOpenTeamChatAuth,
  onExploreModules,
}) => {
  useParallaxGpuCleanup('.parallax-float-hero, .parallax-float-badge');
  const isFullOfGlass = themeId === 'full-of-glass';
  return (
    <main className="px-5 mt-4 space-y-6 pb-48 relative z-10">
      <style>{`
        @keyframes float {
          0%, 100% { transform: translate3d(0, 0px, 0); }
          50% { transform: translate3d(0, -6px, 0); }
        }
        .animate-float {
          animation: float 4s ease-in-out infinite;
        }
      `}</style>

      <div className="flex flex-col items-center justify-center pt-6 pb-4 text-center animate-card-spring">
        <div className="relative w-32 h-32 mb-6 animate-float parallax-float-hero transform-gpu">
          <div
            className="absolute -inset-4 rounded-full pointer-events-none opacity-65"
            style={{
              background: 'radial-gradient(circle, rgba(99, 102, 241, 0.45) 0%, rgba(168, 85, 247, 0.25) 45%, transparent 72%)',
            }}
          />
          
          {/* Crystalline Glass Outer Bezel */}
          <div className="relative w-full h-full rounded-full p-[3px] bg-gradient-to-b from-white/70 via-white/20 to-white/5 dark:from-white/40 dark:via-white/15 dark:to-transparent shadow-[0_16px_36px_rgba(0,0,0,0.4),0_0_24px_rgba(99,102,241,0.25)]">
            <div className="w-full h-full rounded-full overflow-hidden bg-black/20">
              <ImageWithFallback
                src={ownerConfig.avatarUrl}
                alt={ownerConfig.name}
                fallbackText={ownerConfig.name}
                className="w-full h-full rounded-full object-cover relative z-10"
                containerClassName="w-full h-full rounded-full"
              />
            </div>
          </div>

          <div className="absolute -bottom-2 -right-2 bg-gradient-to-r from-amber-400 to-yellow-500 w-10 h-10 rounded-full flex items-center justify-center border-2 border-white/80 dark:border-[#070913] z-20 shadow-lg parallax-float-badge">
            <Crown size={19} className="text-black" />
          </div>
        </div>

        <h2 className={`text-3xl font-extrabold mb-2 bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent transform-gpu ${isDark ? '' : 'drop-shadow-sm'}`}>
          {ownerConfig.name}
        </h2>
        
        <p className={`text-xs font-bold px-3.5 py-1 rounded-full mb-3 liquid-glass-surface parallax-float-badge ${
          isDark 
            ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/20 shadow-[0_0_12px_rgba(99,102,241,0.2)]' 
            : 'bg-indigo-50 text-indigo-600 border border-indigo-200'
        }`}>
          {ownerConfig.title}
        </p>

        <p className={`text-sm max-w-[290px] mx-auto leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
          {ownerConfig.bio}
        </p>
      </div>

      <div
        style={{ animationDelay: '60ms' }}
        className={`relative overflow-hidden p-6 rounded-[2rem] liquid-glass-surface liquid-specular-rim parallax-float-card animate-card-spring ${
          isFullOfGlass
            ? 'bg-gradient-to-br from-white/[0.15] via-cyan-300/[0.06] to-white/[0.04] border border-white/45 shadow-[0_22px_54px_rgba(6,182,212,0.22),inset_0_2px_3px_rgba(255,255,255,0.6)]'
            : isDark 
            ? 'bg-gradient-to-br from-[#16203D]/85 via-[#0E1529]/82 to-[#0B1020]/88 border border-white/[0.16] shadow-[0_20px_48px_rgba(0,0,0,0.52),0_0_28px_rgba(99,102,241,0.14),inset_0_1.5px_2.5px_rgba(255,255,255,0.26)]' 
            : 'bg-gradient-to-br from-white/92 via-indigo-50/40 to-white/82 border border-white shadow-[0_18px_42px_rgba(99,102,241,0.12),inset_0_2px_3px_rgba(255,255,255,1)]'
        }`}
      >
        <div
          className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent pointer-events-none z-10"
          aria-hidden="true"
        />
        <h3 className={`font-extrabold mb-3 tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>About the Platform</h3>
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-200/90' : 'text-gray-600'}`}>
          This platform aggregates top educational resources to make learning accessible and organized for everyone. Explore modules, track progress, and learn effortlessly.
        </p>
        
        <div className="flex gap-3 mt-6">
          <button
            type="button"
            onClick={onExploreModules}
            className="flex-1 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold py-3.5 px-4 rounded-xl text-xs shadow-[0_10px_24px_rgba(99,102,241,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.45)] spring-interactive flex items-center justify-center gap-2 liquid-specular-rim cursor-pointer"
          >
            <Send size={14} /> Explore Modules
          </button>
          {canUseDirectChat ? (
            <button
              type="button"
              onClick={onContactOwner}
              className={`flex-1 font-bold py-3.5 px-4 rounded-xl text-xs spring-interactive flex items-center justify-center gap-2 liquid-glass-surface liquid-specular-rim cursor-pointer ${
                isDark 
                  ? 'bg-gradient-to-b from-white/[0.12] to-white/[0.04] hover:from-white/[0.18] text-white border border-white/15 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.25)]' 
                  : 'bg-white/90 hover:bg-white text-gray-900 border border-white shadow-sm'
              }`}
            >
              <MessageSquare size={14} /> Direct Chat
            </button>
          ) : (
            onOpenTeamChatAuth && (
              <button
                type="button"
                onClick={onOpenTeamChatAuth}
                className={`flex-1 font-bold py-3.5 px-4 rounded-xl text-xs spring-interactive flex items-center justify-center gap-2 liquid-glass-surface liquid-specular-rim cursor-pointer ${
                  isDark 
                    ? 'bg-gradient-to-b from-white/[0.12] to-white/[0.04] hover:from-white/[0.18] text-indigo-200 border border-indigo-400/25 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.25)]' 
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 shadow-sm'
                }`}
              >
                <MessageSquare size={14} /> Admin Contact
              </button>
            )
          )}
        </div>
      </div>
    </main>
  );
};
