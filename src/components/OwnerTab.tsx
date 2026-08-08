import React from 'react';
import { Crown, MessageSquare, Send } from 'lucide-react';
import { OwnerConfig } from '../types';
import { ImageWithFallback } from './ImageWithFallback';

interface OwnerTabProps {
  ownerConfig: OwnerConfig;
  isDark: boolean;
}

export const OwnerTab: React.FC<OwnerTabProps> = ({ ownerConfig, isDark }) => {
  return (
    <main className="px-5 mt-4 space-y-6 pb-32 animate-in fade-in zoom-in-95 duration-300">
      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        .animate-float {
          animation: float 4s ease-in-out infinite;
        }
      `}</style>

      <div className="flex flex-col items-center justify-center pt-8 pb-4 text-center">
        <div className="relative w-32 h-32 mb-6 animate-float transform-gpu">
          <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 rounded-full animate-[spin_6s_linear_infinite] opacity-30 blur-xl"></div>
          <ImageWithFallback
            src={ownerConfig.avatarUrl}
            alt={ownerConfig.name}
            fallbackText={ownerConfig.name}
            className="w-full h-full rounded-full object-cover border-4 border-[#111623] shadow-2xl relative z-10"
            containerClassName="w-full h-full rounded-full border-4 border-[#111623]"
          />
          <div className="absolute -bottom-2 -right-2 bg-gradient-to-r from-yellow-400 to-yellow-600 w-10 h-10 rounded-full flex items-center justify-center border-4 border-[#090C15] z-20 shadow-lg">
            <Crown size={20} className="text-black" />
          </div>
        </div>

        <h2 className={`text-3xl font-extrabold mb-2 bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent transform-gpu ${isDark ? '' : 'drop-shadow-sm'}`}>
          {ownerConfig.name}
        </h2>
        
        <p className={`text-xs font-semibold px-3 py-1 rounded-full mb-3 ${isDark ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'bg-indigo-50 text-indigo-600'}`}>
          {ownerConfig.title}
        </p>

        <p className={`text-sm max-w-[280px] mx-auto leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
          {ownerConfig.bio}
        </p>
      </div>

      <div className={`p-6 rounded-[1.5rem] ${isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'}`}>
        <h3 className={`font-bold mb-3 ${isDark ? 'text-white' : 'text-gray-900'}`}>About the Platform</h3>
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
          This platform aggregates top educational resources to make learning accessible and organized for everyone. Explore modules, track progress, and learn effortlessly.
        </p>
        
        <div className="flex gap-3 mt-6">
          <button className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white font-bold py-3 px-4 rounded-xl transition-all text-xs shadow-lg shadow-indigo-500/20 active:scale-95 flex items-center justify-center gap-2">
            <Send size={14} /> Follow Updates
          </button>
          <button className={`flex-1 font-bold py-3 px-4 rounded-xl transition-all text-xs active:scale-95 flex items-center justify-center gap-2 ${
            isDark ? 'bg-[#1C2235] hover:bg-[#252D45] text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-900'
          }`}>
            <MessageSquare size={14} /> Contact
          </button>
        </div>
      </div>
    </main>
  );
};
