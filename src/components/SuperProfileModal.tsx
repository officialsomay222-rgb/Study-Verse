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
} from 'lucide-react';
import { OwnerConfig, SuperProfileState } from '../types';
import {
  clearAuthFailures,
  getLockoutRemainingMs,
  recordAuthFailure,
  verifyOwnerCredentialsLocal,
} from '../utils/security';
import { apiFetch } from '../utils/apiEndpoint';

interface SuperProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerConfig: OwnerConfig;
  superProfile: SuperProfileState | null;
  onActivate: (state: SuperProfileState) => void;
  onDeactivate: () => void;
  onOpenAdminInbox: () => void;
  isDark: boolean;
}

export const SuperProfileModal: React.FC<SuperProfileModalProps> = ({
  isOpen,
  onClose,
  ownerConfig,
  superProfile,
  onActivate,
  onDeactivate,
  onOpenAdminInbox,
  isDark,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setError('');
      setPassword('');
      setIsVerifying(false);
      return;
    }
    const checkLock = () => {
      const rem = getLockoutRemainingMs('super_profile');
      setLockSeconds(rem > 0 ? Math.ceil(rem / 1000) : 0);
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
      setError('Enter both Owner Username ("owner") and 8-digit Password.');
      return;
    }

    setIsVerifying(true);
    let verified = false;
    let sessionToken: string | undefined;

    try {
      const res = await apiFetch('/api/auth/super-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: rawUser, password: rawPass }),
      });

      if (res.status === 429) {
        const data = await res.json().catch(() => ({}));
        const sec = data.retryAfterSec || 45;
        setLockSeconds(sec);
        setError(data.error || `Too many failed attempts. Wait ${sec}s.`);
        setIsVerifying(false);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          verified = true;
          sessionToken = data.token;
        }
      } else if (res.status === 401) {
        // Authoritative rejection unless client has a newer unsynced local hash
        const localOk = await verifyOwnerCredentialsLocal(rawUser, rawPass, ownerConfig);
        verified = localOk;
      } else {
        verified = await verifyOwnerCredentialsLocal(rawUser, rawPass, ownerConfig);
      }
    } catch {
      // Offline / static fallback using salted SHA-256 hash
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
      ...(sessionToken ? { token: sessionToken } : {}),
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

  const modalContent = (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Super Profile Setup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-[2rem] p-6 relative liquid-glass-surface liquid-specular-rim shadow-2xl border ${
          isDark
            ? 'bg-gradient-to-br from-[#131C36] via-[#0B1122] to-[#080C18] border-white/15 text-white'
            : 'bg-white border-gray-200 text-gray-900'
        }`}
      >
        <div
          className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/70 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                isActivated
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
              }`}
            >
              {isActivated ? <ShieldCheck size={24} /> : <KeyRound size={24} />}
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                Super Profile
              </h2>
              <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                {isActivated
                  ? 'SHA-256 verified Owner access active on device'
                  : 'One-time Owner verification (8-digit protected)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Super Profile"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isDark
                ? 'bg-white/10 hover:bg-white/20 text-gray-300'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
            }`}
          >
            <X size={17} />
          </button>
        </div>

        {isActivated ? (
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
                  You will not be asked for username &amp; password again on this device. Every signed-up user appears in your Direct Chat inbox so you can message or reply to anyone.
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
              Open All User Chats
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
              Enter your Owner username (<strong>{ownerConfig.ownerId || 'owner'}</strong>) &amp; 8-digit Password <strong>once</strong> to unlock all-user chat on this device.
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
                  placeholder={`Enter "${ownerConfig.ownerId || 'owner'}"`}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={lockSeconds > 0 || isVerifying}
                  className={`w-full rounded-xl pl-10 pr-4 py-3 text-sm font-semibold border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                    isDark
                      ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                      : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                  }`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                className={`text-[11px] font-bold uppercase tracking-wider block ${
                  isDark ? 'text-gray-400' : 'text-gray-600'
                }`}
              >
                8-Digit Owner Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Lock size={16} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter 8-digit password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={lockSeconds > 0 || isVerifying}
                  className={`w-full rounded-xl pl-10 pr-11 py-3 text-sm font-semibold border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 tracking-wider ${
                    isDark
                      ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                      : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-indigo-400 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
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
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-amber-500/25 active:scale-[0.98] transition-all cursor-pointer"
              >
                {isVerifying ? 'Verifying...' : 'Activate Once'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
