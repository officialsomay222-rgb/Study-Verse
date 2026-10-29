import React from 'react';
import { Crown, MessageSquare, Send } from 'lucide-react';
import { OwnerConfig, ThemeId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { useParallaxGpuCleanup } from '../utils/gpuLayerManager';

interface OwnerTabProps {
  ownerConfig: OwnerConfig;
  isDark: boolean;
  themeId?: ThemeId;
}

export const OwnerTab: React.FC<OwnerTabProps> = ({ ownerConfig, isDark, themeId }) => {
  useParallaxGpuCleanup('.parallax-float-hero, .parallax-float-badge');
  const isFullOfGlass = themeId === 'full-of-glass';
  return (
    <main className="px-5 mt-4 space-y-6 pb-48 animate-in fade-in zoom-in-95 duration-300 relative z-10">
      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        .animate-float {
          animation: float 4s ease-in-out infinite;
        }
      `}</style>

      <div className="flex flex-col items-center justify-center pt-6 pb-4 text-center">
        <div className="relative w-32 h-32 mb-6 animate-float parallax-float-hero transform-gpu">
          <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 rounded-full animate-[spin_6s_linear_infinite] opacity-40 blur-xl"></div>
          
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

      <div className={`p-6 rounded-[2rem] liquid-glass-surface liquid-specular-rim parallax-float-card transition-all duration-300 ${
        isFullOfGlass
          ? 'bg-white/[0.09] border border-white/35 shadow-[0_20px_50px_rgba(6,182,212,0.18),inset_0_1.5px_2px_rgba(255,255,255,0.45)]'
          : isDark 
          ? 'bg-[#0D1324]/70 border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.18)]' 
          : 'bg-white/75 border border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.08),inset_0_1px_2px_rgba(255,255,255,0.95)]'
      }`}>
        <h3 className={`font-bold mb-3 tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>About the Platform</h3>
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
          This platform aggregates top educational resources to make learning accessible and organized for everyone. Explore modules, track progress, and learn effortlessly.
        </p>
        
        <div className="flex gap-3 mt-6">
          <button className="flex-1 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold py-3.5 px-4 rounded-xl transition-all text-xs shadow-lg shadow-indigo-500/25 active:scale-95 flex items-center justify-center gap-2 liquid-specular-rim">
            <Send size={14} /> Follow Updates
          </button>
          <button className={`flex-1 font-bold py-3.5 px-4 rounded-xl transition-all text-xs active:scale-95 flex items-center justify-center gap-2 liquid-glass-surface liquid-specular-rim ${
            isDark 
              ? 'bg-white/[0.06] hover:bg-white/[0.1] text-white border border-white/10' 
              : 'bg-white/80 hover:bg-white text-gray-900 border border-white/80 shadow-sm'
          }`}>
            <MessageSquare size={14} /> Contact
          </button>
        </div>
      </div>
    </main>
  );
};
