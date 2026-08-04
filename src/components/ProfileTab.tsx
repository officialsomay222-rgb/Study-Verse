import React from 'react';
import {
  User as UserIcon, Bell, Shield, LogOut, ChevronRight, Edit3, Settings
} from 'lucide-react';
import { UserConfig } from '../types';
import { ImageWithFallback } from './ImageWithFallback';

interface ProfileTabProps {
  user: UserConfig;
  isDark: boolean;
  onOpenNameModal: () => void;
  onOpenAdmin: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  user,
  isDark,
  onOpenNameModal,
  onOpenAdmin,
}) => {
  const displayName = user.name.trim() || 'Student User';

  return (
    <main className="px-5 mt-4 space-y-6 pb-8 animate-in fade-in zoom-in-95 duration-300">
      {/* Profile Header */}
      <div className="flex flex-col items-center justify-center pt-6 pb-2">
        <div className="relative group cursor-pointer" onClick={onOpenNameModal}>
          <ImageWithFallback
            src={user.avatarUrl}
            alt={displayName}
            fallbackText={displayName}
            className="w-24 h-24 rounded-full object-cover border-4 border-[#111623] shadow-xl group-hover:scale-105 transition-transform"
            containerClassName="w-24 h-24 rounded-full border-4 border-[#111623]"
          />
          <div className="absolute bottom-0 right-0 w-7 h-7 bg-indigo-500 text-white rounded-full flex items-center justify-center border-2 border-[#111623] shadow-md">
            <Edit3 size={14} />
          </div>
        </div>

        <h2 className={`mt-4 text-2xl font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
          {displayName}
        </h2>
        
        {/* Protected non-exposed user handle */}
        <p className={`text-xs font-mono mt-1 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          ID: #STUDENT-{Math.abs(displayName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % 8999 + 1000)}
        </p>
        
        <div className="flex items-center gap-2 mt-3">
          <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 rounded-full text-xs font-bold tracking-wider border border-indigo-500/20 shadow-inner">
            PRO MEMBER
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className={`p-4 rounded-[1.5rem] flex flex-col items-center justify-center transition-transform hover:-translate-y-1 ${
          isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'
        }`}>
          <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>12</span>
          <span className="text-[10px] font-bold tracking-wider text-gray-500 mt-1">COURSES</span>
        </div>
        <div className={`p-4 rounded-[1.5rem] flex flex-col items-center justify-center transition-transform hover:-translate-y-1 ${
          isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'
        }`}>
          <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>48</span>
          <span className="text-[10px] font-bold tracking-wider text-gray-500 mt-1">HOURS</span>
        </div>
        <div className={`p-4 rounded-[1.5rem] flex flex-col items-center justify-center transition-transform hover:-translate-y-1 ${
          isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'
        }`}>
          <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>8</span>
          <span className="text-[10px] font-bold tracking-wider text-gray-500 mt-1">CERTIFICATES</span>
        </div>
      </div>

      {/* Settings List */}
      <div className="space-y-3">
        <h3 className="text-xs font-extrabold tracking-[0.15em] uppercase text-gray-500 px-1 pt-2">Settings & Admin</h3>
        
        <div className={`rounded-[1.5rem] overflow-hidden ${
          isDark ? 'bg-[#111623] border border-[#1C2235]' : 'bg-white border border-gray-100 shadow-sm'
        }`}>
          {/* Edit Profile */}
          <button
            onClick={onOpenNameModal}
            className="w-full flex items-center justify-between p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left"
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${
                isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'
              }`}>
                <UserIcon size={18} />
              </div>
              <div>
                <span className={`font-semibold text-sm block ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Change Display Name & Avatar
                </span>
                <span className="text-xs text-gray-400">Update your public profile details</span>
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-[#1C2235]' : 'bg-gray-50'}`}></div>

          {/* Admin Panel Route Link */}
          <button
            onClick={onOpenAdmin}
            className="w-full flex items-center justify-between p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left"
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${
                isDark ? 'bg-indigo-500/20 text-indigo-400' : 'bg-indigo-100 text-indigo-700'
              }`}>
                <Settings size={18} />
              </div>
              <div>
                <span className={`font-semibold text-sm block ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Admin Panel (/admin)
                </span>
                <span className="text-xs text-gray-400">Add modules, edit images & quotes</span>
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-[#1C2235]' : 'bg-gray-50'}`}></div>

          <button className="w-full flex items-center justify-between p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${
                isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'
              }`}>
                <Bell size={18} />
              </div>
              <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-gray-900'}`}>Notifications</span>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
          </button>

          <div className={`h-[1px] w-full ${isDark ? 'bg-[#1C2235]' : 'bg-gray-50'}`}></div>

          <button className="w-full flex items-center justify-between p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group text-left">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${
                isDark ? 'bg-[#1A2035] text-[#7B85FE]' : 'bg-indigo-50 text-indigo-600'
              }`}>
                <Shield size={18} />
              </div>
              <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-gray-900'}`}>Privacy & Security</span>
            </div>
            <ChevronRight size={18} className="text-gray-500 group-hover:text-indigo-500 transition-colors" />
          </button>
        </div>
      </div>
      
      <div className="pt-2">
        <button
          onClick={onOpenNameModal}
          className="w-full flex items-center justify-center gap-2 p-4 rounded-[1.5rem] bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold active:scale-[0.98] transition-all text-sm"
        >
          <LogOut size={18} />
          Reset Profile Settings
        </button>
      </div>
    </main>
  );
};
