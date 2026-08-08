import React from 'react';
import {
  User as UserIcon, Shield, LogOut, ChevronRight, Edit3, Moon, Sun, Sparkles
} from 'lucide-react';
import { UserConfig } from '../types';
import { ImageWithFallback } from './ImageWithFallback';

interface ProfileTabProps {
  user: UserConfig;
  isDark: boolean;
  onOpenNameModal: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  user,
  isDark,
  onOpenNameModal,
}) => {
  const displayName = user.name.trim() || 'Student User';

  return (
    <main className="px-5 mt-4 space-y-6 pb-32 animate-in fade-in zoom-in-95 duration-300">
      {/* Clean Profile Header */}
      <div className={`p-6 rounded-[2rem] text-center relative overflow-hidden transition-all ${
        isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-md'
      }`}>
        {/* Glow backdrop */}
        {isDark && (
          <div className="absolute top-[-20%] right-[-10%] w-40 h-40 bg-indigo-500/10 rounded-full blur-[40px] pointer-events-none"></div>
        )}

        <div className="flex flex-col items-center justify-center relative z-10">
          <div className="relative group cursor-pointer" onClick={onOpenNameModal}>
            <ImageWithFallback
              src={user.avatarUrl}
              alt={displayName}
              fallbackText={displayName}
              className="w-24 h-24 rounded-full object-cover border-4 border-indigo-500/30 shadow-xl group-hover:scale-105 transition-transform"
              containerClassName="w-24 h-24 rounded-full border-4 border-indigo-500/30"
            />
            <div className="absolute bottom-0 right-0 w-8 h-8 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-full flex items-center justify-center border-2 border-[#111623] shadow-lg group-hover:scale-110 transition-transform">
              <Edit3 size={14} />
            </div>
          </div>

          <h2 className={`mt-4 text-2xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
            {displayName}
          </h2>

          <div className="flex items-center gap-2 mt-2">
            <span className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-500/10 text-indigo-400 rounded-full text-xs font-bold tracking-wide border border-indigo-500/20 shadow-sm">
              <Sparkles size={12} /> ACTIVE MEMBER
            </span>
          </div>

          <button
            onClick={onOpenNameModal}
            className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition-all active:scale-95"
          >
            Edit Profile & Photo
          </button>
        </div>
      </div>

      {/* Clean Settings List */}
      <div className="space-y-3">
        <h3 className="text-xs font-extrabold tracking-[0.15em] uppercase text-gray-500 px-1 pt-1">
          Account Settings
        </h3>
        
        <div className={`rounded-[1.8rem] overflow-hidden ${
          isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'
        }`}>
          {/* Edit Profile */}
          <button
            onClick={onOpenNameModal}
            className="w-full flex items-center justify-between p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left"
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 ${
                isDark ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'bg-indigo-50 text-indigo-600'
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
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-[#1C2235]' : 'bg-gray-100'}`}></div>

          {/* Privacy Notice */}
          <div className="p-4 flex items-center gap-3.5">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
              isDark ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' : 'bg-purple-50 text-purple-600'
            }`}>
              <Shield size={18} />
            </div>
            <div>
              <span className={`font-bold text-sm block ${isDark ? 'text-white' : 'text-gray-900'}`}>
                Public Access Controlled
              </span>
              <span className="text-xs text-gray-400">App content and modules are managed by owner</span>
            </div>
          </div>
        </div>
      </div>
      
      {/* Reset Action */}
      <div className="pt-2">
        <button
          onClick={onOpenNameModal}
          className="w-full flex items-center justify-center gap-2 p-4 rounded-[1.5rem] bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold active:scale-[0.98] transition-all text-xs border border-red-500/20"
        >
          <LogOut size={16} />
          Reset Profile Details
        </button>
      </div>
    </main>
  );
};

