import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  X,
  MessageCircle,
  LogOut,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  KeyRound,
  ShieldAlert,
  Crown,
  Users,
  RotateCw,
} from 'lucide-react';
import {
  OwnerConfig,
  SuperProfileState,
  TeamChatAccessState,
  TeamMemberAccount,
} from '../types';
import {
  clearAuthFailures,
  getLockoutRemainingMs,
  recordAuthFailure,
  verifyOwnerCredentialsLocal,
  verifyTeamCredentialsLocal,
} from '../utils/security';
import {
  CURRENT_PROFILE_SYNC_VERSION,
  fetchGlobalOwnerConfigFromFirestore,
  fetchTeamMembersFromFirestore,
  getTeamAdminChatId,
  syncChatUserProfile,
} from '../firebase';
import {
  useVisualViewportKeyboard,
  scrollFocusedFieldIntoView,
} from '../utils/safeArea';

interface SuperProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'owner' | 'team_chat';
  ownerConfig: OwnerConfig;
  superProfile: SuperProfileState | null;
  onActivate: (state: SuperProfileState) => void;
  onDeactivate: () => void;
  onOpenAdminInbox: () => void;
  teamChatAccess?: TeamChatAccessState | null;
  onActivateTeamChat?: (state: TeamChatAccessState) => void;
  onDeactivateTeamChat?: () => void;
  onOpenDirectChat?: () => void;
  userAvatarUrl?: string;
  isDark: boolean;
}

export const SuperProfileModal: React.FC<SuperProfileModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'owner',
  ownerConfig,
  superProfile,
  onActivate,
  onDeactivate,
  onOpenAdminInbox,
  teamChatAccess = null,
  onActivateTeamChat,
  onDeactivateTeamChat,
  onOpenDirectChat,
  userAvatarUrl = '',
  isDark,
}) => {
  const [mode, setMode] = useState<'owner' | 'team_chat'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);

  // Listed Team Admin one-time form state
  const [adminLoginId, setAdminLoginId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [isVerifyingAdmin, setIsVerifyingAdmin] = useState(false);
  const [adminLockSeconds, setAdminLockSeconds] = useState(0);
  const [isSwitchingAdmin, setIsSwitchingAdmin] = useState(false);
  const { isKeyboardOpen, visibleHeight, offsetTop } = useVisualViewportKeyboard(isOpen);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) {
      setError('');
      setPassword('');
      setIsVerifying(false);
      setAdminError('');
      setAdminPassword('');
      setIsVerifyingAdmin(false);
      setIsSwitchingAdmin(false);
      return;
    }
    const checkLock = () => {
      const rem = getLockoutRemainingMs('super_profile');
      setLockSeconds(rem > 0 ? Math.ceil(rem / 1000) : 0);
      const adminRem = getLockoutRemainingMs('team_chat_access');
      setAdminLockSeconds(adminRem > 0 ? Math.ceil(adminRem / 1000) : 0);
    };
    checkLock();
    const timer = setInterval(checkLock, 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isActivated = Boolean(superProfile?.activated);
  const isTeamChatActive = Boolean(teamChatAccess?.activated);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const rem = getLockoutRemainingMs('super_profile');
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      setLockSeconds(sec);
      setError(`Security lock active. Try again in ${sec}s.`);
      return;
    }

    const rawUser = username.trim().toLowerCase();
    const rawPass = password.trim();

    if (!rawUser || !rawPass) {
      setError('Enter both Owner Username ("owner") and 4+ digit Password.');
      return;
    }

    setIsVerifying(true);
    let verified = false;

    try {
      const latestOwner = (await fetchGlobalOwnerConfigFromFirestore()) || ownerConfig;
      verified = await verifyOwnerCredentialsLocal(rawUser, rawPass, latestOwner);
    } catch {
      verified = await verifyOwnerCredentialsLocal(rawUser, rawPass, ownerConfig);
    }

    setIsVerifying(false);

    if (!verified) {
      const failInfo = recordAuthFailure('super_profile');
      if (failInfo.lockedUntil > Date.now()) {
        const sec = Math.ceil((failInfo.lockedUntil - Date.now()) / 1000);
        setLockSeconds(sec);
        setError(`Too many wrong attempts. Locked for ${sec}s.`);
      } else {
        const left = Math.max(0, 5 - failInfo.failures);
        setError(
          left > 0
            ? `Incorrect Owner Username or Password (${left} attempt${left === 1 ? '' : 's'} before cooldown).`
            : 'Incorrect Owner Username or Password.'
        );
      }
      return;
    }

    clearAuthFailures('super_profile');
    const nextState: SuperProfileState = {
      activated: true,
      username: rawUser,
      activatedAt: Date.now(),
    };

    onActivate(nextState);
    setPassword('');
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([12, 24]);
      } catch {
        // ignore
      }
    }
  };

  const handleVerifyTeamAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');

    const rem = getLockoutRemainingMs('team_chat_access');
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      setAdminLockSeconds(sec);
      setAdminError(`Security lock active. Try again in ${sec}s.`);
      return;
    }

    const rawId = adminLoginId.trim().toLowerCase().replace(/\s+/g, '');
    const rawPass = adminPassword.trim();

    if (!rawId || !rawPass) {
      setAdminError('Enter the Listed Admin ID and Password given by the Owner.');
      return;
    }

    setIsVerifyingAdmin(true);

    let teamList: TeamMemberAccount[] = Array.isArray(ownerConfig.teamMembers)
      ? [...ownerConfig.teamMembers]
      : [];

    // Also pull latest listed team members directly from Firestore config/global so newly created admins work immediately
    try {
      const fsTeam = await fetchTeamMembersFromFirestore();
      if (Array.isArray(fsTeam) && fsTeam.length > 0) {
        const byId = new Map<string, TeamMemberAccount>();
        teamList.forEach((m) => {
          if (m?.userId) byId.set(m.userId.toLowerCase(), m);
        });
        fsTeam.forEach((m: TeamMemberAccount) => {
          if (m?.userId) byId.set(m.userId.toLowerCase(), m);
        });
        teamList = Array.from(byId.values());
      }
    } catch {
      // ignore and rely on hydrated ownerConfig
    }

    const existingAccount = teamList.find(
      (m) => (m.userId || '').trim().toLowerCase() === rawId
    );

    if (existingAccount && existingAccount.active === false) {
      setIsVerifyingAdmin(false);
      setAdminError('This Admin account is currently paused by the Owner.');
      return;
    }

    const matched = await verifyTeamCredentialsLocal(rawId, rawPass, teamList);
    if (!matched) {
      setIsVerifyingAdmin(false);
      const failInfo = recordAuthFailure('team_chat_access');
      if (failInfo.lockedUntil > Date.now()) {
        const sec = Math.ceil((failInfo.lockedUntil - Date.now()) / 1000);
        setAdminLockSeconds(sec);
        setAdminError(`Too many wrong attempts. Locked for ${sec}s.`);
      } else {
        const left = Math.max(0, 5 - failInfo.failures);
        setAdminError(
          left > 0
            ? `Invalid Listed Admin ID or Password (${left} attempt${left === 1 ? '' : 's'} left).`
            : 'Invalid Listed Admin ID or Password.'
        );
      }
      return;
    }

    const chatId = getTeamAdminChatId(matched.userId);
    if (!chatId) {
      setIsVerifyingAdmin(false);
      setAdminError('Invalid Admin ID format for Direct Chat.');
      return;
    }

    // Register / update the listed admin's 1-on-1 profile in Cloud Firestore immediately
    await syncChatUserProfile({
      userId: chatId,
      name: matched.name || matched.userId,
      avatarUrl: userAvatarUrl || '',
      isFirstTime: false,
      createdAt: matched.createdAt || Date.now(),
      profileSyncVersion: CURRENT_PROFILE_SYNC_VERSION,
    }).catch(() => false);

    setIsVerifyingAdmin(false);
    clearAuthFailures('team_chat_access');

    const nextAccess: TeamChatAccessState = {
      activated: true,
      memberId: matched.id,
      userId: matched.userId,
      name: matched.name || matched.userId,
      chatId,
      activatedAt: Date.now(),
    };

    onActivateTeamChat?.(nextAccess);
    setIsSwitchingAdmin(false);
    setAdminPassword('');
    setAdminLoginId('');
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([12, 24]);
      } catch {
        // ignore
      }
    }
  };

  const overlayViewportStyle: React.CSSProperties | undefined =
    isKeyboardOpen && visibleHeight > 0
      ? {
          top: `${offsetTop}px`,
          bottom: 'auto',
          height: `${visibleHeight}px`,
        }
      : undefined;

  const sheetMaxHeightStyle: React.CSSProperties | undefined =
    isKeyboardOpen && visibleHeight > 0
      ? { maxHeight: `${Math.max(240, visibleHeight - 12)}px` }
      : undefined;

  const modalContent = (
    <div
      style={overlayViewportStyle}
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Direct Chat Access Setup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={sheetMaxHeightStyle}
        className={`w-full sm:max-w-md max-h-[94dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[2rem] sm:rounded-[2rem] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 relative liquid-glass-surface liquid-specular-rim shadow-2xl border-t sm:border ${
          isDark
            ? 'bg-gradient-to-br from-[#131C36] via-[#0B1122] to-[#080C18] border-white/15 text-white'
            : 'bg-white border-gray-200 text-gray-900'
        }`}
      >
        <div
          className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/70 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Mobile drag handle */}
        <div className="sm:hidden pb-3 flex justify-center" aria-hidden="true">
          <span
            className={`w-10 h-1 rounded-full ${
              isDark ? 'bg-white/20' : 'bg-gray-300'
            }`}
          />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                (mode === 'owner' ? isActivated : isTeamChatActive)
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : mode === 'team_chat'
                  ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                  : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
              }`}
            >
              {(mode === 'owner' ? isActivated : isTeamChatActive) ? (
                <ShieldCheck size={22} />
              ) : mode === 'team_chat' ? (
                <Users size={21} />
              ) : (
                <KeyRound size={22} />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold tracking-tight truncate">
                {mode === 'owner' ? 'Super Profile' : 'Listed Admin Chat'}
              </h2>
              <p className={`text-xs leading-snug ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                {mode === 'owner'
                  ? isActivated
                    ? 'Verified Owner access active on device'
                    : 'One-time Owner verification (4+ digit protected)'
                  : isTeamChatActive
                  ? 'One-time Admin verification active for Owner chat'
                  : 'One-time Admin ID login to message the Owner'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Verification Modal"
            className={`min-w-[44px] min-h-[44px] -mr-1.5 -mt-1 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'bg-white/10 hover:bg-white/20 text-gray-300'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher: Owner vs Listed Admin */}
        {onActivateTeamChat && (
          <div
            className={`grid grid-cols-2 gap-1.5 p-1 rounded-2xl mb-4 border ${
              isDark ? 'bg-white/[0.04] border-white/10' : 'bg-gray-100 border-gray-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setMode('owner')}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'owner'
                  ? 'bg-amber-500 text-black shadow-sm'
                  : isDark
                  ? 'text-gray-300 hover:text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Crown size={14} />
              <span>Owner Profile</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('team_chat')}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'team_chat'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : isDark
                  ? 'text-gray-300 hover:text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Users size={14} />
              <span>Listed Admin</span>
            </button>
          </div>
        )}

        {mode === 'owner' ? (
          isActivated ? (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border flex items-start gap-3 ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <CheckCircle2 size={20} className="text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold text-sm mb-0.5">
                    Device Verified ({superProfile?.username || ownerConfig.ownerId || 'owner'})
                  </p>
                  <p className="opacity-85">
                    You will not be asked for username &amp; password again on this device. Private 1-on-1 Firestore chat with all active listed Admins is ready.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminInbox();
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 active:scale-[0.98] transition-all cursor-pointer"
              >
                <MessageCircle size={18} />
                Open Private Direct Chat
              </button>

              <button
                type="button"
                onClick={onDeactivate}
                className={`w-full py-3 px-4 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/25'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-200'
                }`}
              >
                <LogOut size={15} />
                Deactivate Super Profile on This Device
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div
                className={`p-3.5 rounded-2xl border text-xs leading-relaxed ${
                  isDark
                    ? 'bg-indigo-500/10 border-indigo-400/20 text-indigo-200'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                }`}
              >
                Enter your Owner username (<strong>{ownerConfig.ownerId || 'owner'}</strong>) &amp; 4+ digit Password <strong>once</strong> to unlock Private 1-on-1 Direct Chat on this device.
              </div>

              {lockSeconds > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-2">
                  <ShieldAlert size={16} className="shrink-0" />
                  <span>Brute-force guard active: wait {lockSeconds}s before trying again.</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  className={`text-[11px] font-bold uppercase tracking-wider block ${
                    isDark ? 'text-gray-400' : 'text-gray-600'
                  }`}
                >
                  Owner Username
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <UserCheck size={16} />
                  </div>
                  <input
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    placeholder={`Enter "${ownerConfig.ownerId || 'owner'}"`}
                    value={username}
                    onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={lockSeconds > 0 || isVerifying}
                    className={`w-full min-h-[48px] rounded-xl pl-10 pr-4 py-3 text-base sm:text-sm font-semibold border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                      isDark
                        ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                        : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  className={`text-xs font-semibold block ${
                    isDark ? 'text-gray-300' : 'text-gray-700'
                  }`}
                >
                  4+ Digit Owner Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    placeholder="Enter 4+ digit password"
                    value={password}
                    onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={lockSeconds > 0 || isVerifying}
                    className={`w-full min-h-[48px] rounded-xl pl-10 pr-12 py-3 text-base sm:text-sm font-semibold border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 tracking-wider ${
                      isDark
                        ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                        : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center text-gray-400 hover:text-indigo-400 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className={`min-h-[48px] flex-1 py-3 px-4 rounded-2xl text-sm font-bold border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-white/[0.1] border-white/10 text-gray-300'
                      : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={lockSeconds > 0 || isVerifying}
                  className="min-h-[48px] flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-amber-500/25 active:scale-[0.98] transition-all cursor-pointer"
                >
                  {isVerifying ? 'Verifying...' : 'Activate Once'}
                </button>
              </div>
            </form>
          )
        ) : isTeamChatActive && teamChatAccess && !isSwitchingAdmin ? (
          <div className="space-y-3.5">
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <CheckCircle2 size={20} className="text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-sm mb-0.5">
                  Admin Verified ({teamChatAccess.name} · @{teamChatAccess.userId})
                </p>
                <p className="opacity-85">
                  One-time device access saved. You can now open Direct Chat anytime to message <span className="font-semibold">{ownerConfig.name || 'the Owner'}</span> via Firestore (text &amp; photos).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenDirectChat) {
                  onOpenDirectChat();
                } else {
                  onOpenAdminInbox();
                }
              }}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 active:scale-[0.98] transition-all cursor-pointer"
            >
              <MessageCircle size={18} />
              Open Direct Chat with Owner
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminError('');
                setAdminLoginId('');
                setAdminPassword('');
                setIsSwitchingAdmin(true);
              }}
              className={`w-full py-3 px-4 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border-indigo-400/30'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
              }`}
            >
              <RotateCw size={15} />
              Switch to Another Listed Admin
            </button>

            {onDeactivateTeamChat && (
              <button
                type="button"
                onClick={onDeactivateTeamChat}
                className={`w-full py-3 px-4 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/25'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-200'
                }`}
              >
                <LogOut size={15} />
                Remove Admin Chat Access on This Device
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleVerifyTeamAdminSubmit} className="space-y-4">
            <div
              className={`p-3.5 rounded-2xl border text-xs leading-relaxed ${
                isDark
                  ? 'bg-indigo-500/10 border-indigo-400/20 text-indigo-200'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}
            >
              Listed in the Admin Panel? Enter your <strong>Admin ID</strong> &amp; <strong>Password</strong> once on this device to unlock private Firestore chat with {ownerConfig.name || 'the Owner'}.
            </div>

            {adminLockSeconds > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-2">
                <ShieldAlert size={16} className="shrink-0" />
                <span>Brute-force guard active: wait {adminLockSeconds}s before trying again.</span>
              </div>
            )}

            {adminError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{adminError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                className={`text-[11px] font-bold uppercase tracking-wider block ${
                  isDark ? 'text-gray-400' : 'text-gray-600'
                }`}
              >
                Listed Admin ID
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <UserCheck size={16} />
                </div>
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  placeholder="e.g. rahul01"
                  value={adminLoginId}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => setAdminLoginId(e.target.value)}
                  disabled={adminLockSeconds > 0 || isVerifyingAdmin}
                  className={`w-full min-h-[48px] rounded-xl pl-10 pr-4 py-3 text-base sm:text-sm font-semibold border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                    isDark
                      ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                      : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                  }`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                className={`text-xs font-semibold block ${
                  isDark ? 'text-gray-300' : 'text-gray-700'
                }`}
              >
                Admin Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Lock size={16} />
                </div>
                <input
                  type={showAdminPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  placeholder="Enter your admin password"
                  value={adminPassword}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  disabled={adminLockSeconds > 0 || isVerifyingAdmin}
                  className={`w-full min-h-[48px] rounded-xl pl-10 pr-12 py-3 text-base sm:text-sm font-semibold border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 tracking-wider ${
                    isDark
                      ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                      : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((prev) => !prev)}
                  aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center text-gray-400 hover:text-indigo-400 cursor-pointer"
                >
                  {showAdminPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (isSwitchingAdmin) {
                    setIsSwitchingAdmin(false);
                    setAdminError('');
                  } else {
                    onClose();
                  }
                }}
                className={`min-h-[48px] flex-1 py-3 px-4 rounded-2xl text-sm font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.1] border-white/10 text-gray-300'
                    : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
                }`}
              >
                {isSwitchingAdmin ? 'Back' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={adminLockSeconds > 0 || isVerifyingAdmin}
                className="min-h-[48px] flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 active:scale-[0.98] transition-all cursor-pointer"
              >
                {isVerifyingAdmin ? 'Verifying...' : isSwitchingAdmin ? 'Switch Admin' : 'Verify & Unlock'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
