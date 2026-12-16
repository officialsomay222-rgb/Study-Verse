import React, { useState, useEffect, useRef } from 'react';
import {
  AtSign,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  Check,
  X,
  Upload,
  Loader2,
  Crown,
  ShieldAlert,
  AlertCircle,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  Camera,
} from 'lucide-react';
import {
  GlassSettings,
  OwnerConfig,
  RegisteredUserAccount,
  SuperProfileState,
  TeamChatAccessState,
} from '../types';
import {
  checkUsernameAvailability,
  fetchGlobalOwnerConfigFromFirestore,
  getTeamAdminChatId,
  isNativeGoogleSignInCancelled,
  mapFirebaseAuthError,
  registerWithUsernameEmailPassword,
  sendUserPasswordReset,
  signInWithGoogleAccount,
  signInWithUsernameOrEmail,
} from '../firebase';
import {
  clearAuthFailures,
  getLockoutRemainingMs,
  isValidEmailAddress,
  normalizeUsername,
  recordAuthFailure,
  validateUsernameFormat,
  verifyOwnerCredentialsLocal,
  verifyTeamCredentialsLocal,
} from '../utils/security';
import { compressImageFileLightweight } from '../utils/imageProcessor';
import {
  useSafeAreaOffsets,
  useVisualViewportKeyboard,
  scrollFocusedFieldIntoView,
} from '../utils/safeArea';
import { ImageWithFallback } from './ImageWithFallback';
import { PRESET_BOT_ITEMS } from './NameSetupModal';

interface AuthGateModalProps {
  ownerConfig: OwnerConfig;
  isDark: boolean;
  glassSettings?: GlassSettings;
  suspendedMessage?: string | null;
  onUserAuthenticated: (account: RegisteredUserAccount) => void;
  onOwnerAuthenticated: (state: SuperProfileState) => void;
  onTeamAdminAuthenticated: (state: TeamChatAccessState) => void;
}

type AuthMode = 'signin' | 'signup' | 'owner';

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  ownerConfig,
  isDark,
  glassSettings,
  suspendedMessage,
  onUserAuthenticated,
  onOwnerAuthenticated,
  onTeamAdminAuthenticated,
}) => {
  const { topSafePadding, bottomSafeOffset } = useSafeAreaOffsets(
    glassSettings?.navBarMode || 'auto'
  );
  const { isKeyboardOpen, keyboardInsetBottom, visibleHeight } = useVisualViewportKeyboard(true);

  const [mode, setMode] = useState<AuthMode>('signin');

  // Sign In State
  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPass, setShowSignInPass] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [signInError, setSignInError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [userLockSec, setUserLockSec] = useState(0);

  // Sign Up State
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [usernameMsg, setUsernameMsg] = useState('');
  const [email, setEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPass, setShowSignUpPass] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(PRESET_BOT_ITEMS[0].url);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [signUpError, setSignUpError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Owner / Listed Admin State
  const [ownerLoginId, setOwnerLoginId] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPass, setShowOwnerPass] = useState(false);
  const [isVerifyingOwner, setIsVerifyingOwner] = useState(false);
  const [ownerError, setOwnerError] = useState('');
  const [ownerLockSec, setOwnerLockSec] = useState(0);

  // Lockout countdown ticker
  useEffect(() => {
    const syncLocks = () => {
      const uRem = getLockoutRemainingMs('user_login');
      const aRem = getLockoutRemainingMs('admin');
      setUserLockSec(uRem > 0 ? Math.ceil(uRem / 1000) : 0);
      setOwnerLockSec(aRem > 0 ? Math.ceil(aRem / 1000) : 0);
    };
    syncLocks();
    const timer = window.setInterval(syncLocks, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Debounced live unique username availability check
  useEffect(() => {
    if (mode !== 'signup') return;
    const raw = username.trim();
    if (!raw) {
      setUsernameStatus('idle');
      setUsernameMsg('');
      return;
    }

    const formatCheck = validateUsernameFormat(raw);
    if (!formatCheck.valid) {
      setUsernameStatus('invalid');
      setUsernameMsg(formatCheck.reason || 'Invalid username.');
      return;
    }

    setUsernameStatus('checking');
    setUsernameMsg('Checking availability...');
    let cancelled = false;

    const handle = window.setTimeout(async () => {
      const res = await checkUsernameAvailability(formatCheck.normalized);
      if (cancelled) return;
      if (res.available) {
        setUsernameStatus('available');
        setUsernameMsg(`@${res.normalized} is available`);
      } else {
        setUsernameStatus('taken');
        setUsernameMsg(res.reason || `@${res.normalized} is already taken.`);
      }
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [username, mode]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) {
      if (inputEl) inputEl.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setSignUpError('Selected image is too large (max 20 MB).');
      if (inputEl) inputEl.value = '';
      return;
    }
    setIsUploadingAvatar(true);
    try {
      setSignUpError('');
      // Compact ~45 KB avatar keeps Firestore Spark storage capacity over 20,000+ accounts
      const compressed = await compressImageFileLightweight(file, {
        maxDimension: 360,
        quality: 0.56,
        maxBytes: 48_000,
      });
      if (!compressed) {
        throw new Error('Could not process image.');
      }
      setAvatarUrl(compressed);
    } catch {
      setSignUpError('Could not process that photo. Try another image or pick a bot avatar.');
    } finally {
      if (inputEl) inputEl.value = '';
      setIsUploadingAvatar(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInError('');
    setResetNotice('');

    const rem = getLockoutRemainingMs('user_login');
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      setUserLockSec(sec);
      setSignInError(`Too many failed attempts. Wait ${sec}s and retry.`);
      return;
    }

    if (!signInIdentifier.trim() || !signInPassword) {
      setSignInError('Enter your saved Name, @username, or Email ID and password.');
      return;
    }

    setIsSigningIn(true);
    try {
      const account = await signInWithUsernameOrEmail({
        identifier: signInIdentifier,
        password: signInPassword,
      });
      clearAuthFailures('user_login');
      onUserAuthenticated(account);
    } catch (err) {
      const fail = recordAuthFailure('user_login');
      const friendly = mapFirebaseAuthError(err);
      if (fail.lockedUntil > Date.now()) {
        const sec = Math.ceil((fail.lockedUntil - Date.now()) / 1000);
        setUserLockSec(sec);
        setSignInError(`Too many failed attempts. Cooldown active (${sec}s).`);
      } else {
        setSignInError(friendly);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSignInError('');
    setSignUpError('');
    setResetNotice('');
    setIsGoogleLoading(true);
    try {
      const account = await signInWithGoogleAccount();
      clearAuthFailures('user_login');
      onUserAuthenticated(account);
    } catch (err) {
      if (isNativeGoogleSignInCancelled(err)) {
        return;
      }
      const friendly = mapFirebaseAuthError(err);
      if (!friendly) return;
      if (mode === 'signup') {
        setSignUpError(friendly);
      } else {
        setSignInError(friendly);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setSignInError('');
    setResetNotice('');
    if (!signInIdentifier.trim()) {
      setSignInError('Enter your saved Name, @username, or Email ID first.');
      return;
    }
    setIsSendingReset(true);
    try {
      const sentEmail = await sendUserPasswordReset(signInIdentifier);
      setResetNotice(`Password reset link sent to ${sentEmail}. Check your inbox or spam folder.`);
    } catch (err) {
      setSignInError(mapFirebaseAuthError(err));
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignUpError('');

    const uCheck = validateUsernameFormat(username);
    if (!uCheck.valid) {
      setSignUpError(uCheck.reason || 'Choose a valid unique username.');
      return;
    }
    if (usernameStatus === 'taken') {
      setSignUpError(`@${uCheck.normalized} is already taken. Pick a different username.`);
      return;
    }
    if (!isValidEmailAddress(email)) {
      setSignUpError('Enter a valid Email ID (e.g. student@gmail.com).');
      return;
    }
    if (signUpPassword.length < 6) {
      setSignUpError('Password must be at least 6 characters.');
      return;
    }

    const cleanName = displayName.trim().replace(/\s+/g, ' ');
    const letterCount = (
      cleanName.match(/[a-zA-Z\u00C0-\u024F\u0900-\u097F\u0980-\u0DFF\u4E00-\u9FFF]/g) || []
    ).length;
    if (cleanName.length < 3 || letterCount < 3) {
      setSignUpError('Display Name must have at least 3 letters.');
      return;
    }

    setIsSigningUp(true);
    try {
      const account = await registerWithUsernameEmailPassword({
        username: uCheck.normalized,
        email: email.trim().toLowerCase(),
        password: signUpPassword,
        displayName: cleanName,
        avatarUrl,
      });
      onUserAuthenticated(account);
    } catch (err) {
      setSignUpError(mapFirebaseAuthError(err));
    } finally {
      setIsSigningUp(false);
    }
  };

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerError('');

    const rem = getLockoutRemainingMs('admin');
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      setOwnerLockSec(sec);
      setOwnerError(`Too many wrong attempts. Locked for ${sec}s.`);
      return;
    }

    const rawId = ownerLoginId.trim().toLowerCase();
    const rawPass = ownerPassword.trim();
    if (!rawId || !rawPass) {
      setOwnerError('Enter both Owner/Admin ID and Password.');
      return;
    }

    setIsVerifyingOwner(true);
    let liveOwnerConfig = ownerConfig;
    try {
      const remote = await fetchGlobalOwnerConfigFromFirestore();
      if (remote) liveOwnerConfig = remote;
    } catch {
      // use hydrated local config when offline
    }

    const isOwnerMatch = await verifyOwnerCredentialsLocal(rawId, rawPass, liveOwnerConfig);
    if (isOwnerMatch) {
      clearAuthFailures('admin');
      setIsVerifyingOwner(false);
      onOwnerAuthenticated({
        activated: true,
        username: (liveOwnerConfig.ownerId || 'owner').trim().toLowerCase(),
        activatedAt: Date.now(),
      });
      return;
    }

    const teamList = Array.isArray(liveOwnerConfig.teamMembers) ? liveOwnerConfig.teamMembers : [];
    const matchedMember = await verifyTeamCredentialsLocal(rawId, rawPass, teamList);
    setIsVerifyingOwner(false);

    if (matchedMember) {
      if (matchedMember.active === false) {
        setOwnerError('This Admin account is currently paused by the Owner.');
        return;
      }
      clearAuthFailures('admin');
      onTeamAdminAuthenticated({
        activated: true,
        memberId: matchedMember.id,
        userId: matchedMember.userId,
        name: matchedMember.name || matchedMember.userId,
        chatId: getTeamAdminChatId(matchedMember.userId),
        activatedAt: Date.now(),
      });
      return;
    }

    const fail = recordAuthFailure('admin');
    if (fail.lockedUntil > Date.now()) {
      const sec = Math.ceil((fail.lockedUntil - Date.now()) / 1000);
      setOwnerLockSec(sec);
      setOwnerError(`Too many wrong attempts. Locked for ${sec}s.`);
    } else {
      const left = Math.max(0, 5 - fail.failures);
      setOwnerError(
        left > 0
          ? `Invalid Owner/Admin ID or Password (${left} attempt${left === 1 ? '' : 's'} left).`
          : 'Invalid Owner/Admin ID or Password.'
      );
    }
  };

  const inputBaseClass = isDark
    ? 'bg-white/[0.06] border-white/15 text-white placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div
      style={{
        paddingTop: topSafePadding,
        paddingBottom:
          keyboardInsetBottom > 0 ? `${keyboardInsetBottom + 16}px` : bottomSafeOffset,
        minHeight: isKeyboardOpen && visibleHeight > 0 ? `${visibleHeight}px` : undefined,
      }}
      className={`min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-6 relative overflow-y-auto transition-colors duration-300 ${
        isDark
          ? 'bg-gradient-to-b from-[#070913] via-[#0B101E] to-[#070913] text-white'
          : 'bg-gradient-to-b from-[#F0F4F8] via-[#F8FAFC] to-[#EEF2F6] text-slate-900'
      }`}
    >
      {/* Subtle Ambient Orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div
          className={`absolute -top-24 -left-24 w-72 h-72 rounded-full blur-[54px] ${
            isDark ? 'bg-indigo-600/20' : 'bg-indigo-400/20'
          }`}
        />
        <div
          className={`absolute -bottom-24 -right-24 w-72 h-72 rounded-full blur-[54px] ${
            isDark ? 'bg-cyan-500/15' : 'bg-cyan-400/20'
          }`}
        />
      </div>

      <div
        className={`relative z-10 w-full max-w-md rounded-[2rem] border p-5 sm:p-7 shadow-2xl space-y-5 overflow-hidden ${
          isDark
            ? 'bg-[#0E1528]/95 border-white/15 shadow-black/60'
            : 'bg-white/95 border-slate-200/90 shadow-indigo-950/10'
        }`}
      >
        <div
          className="absolute top-0 inset-x-10 h-[1.5px] bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Brand Identity Header */}
        <div className="text-center space-y-1.5">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30 font-black text-lg">
              SV
            </div>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">StudyVerse</h1>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {mode === 'signin'
              ? 'Sign in with your saved Name, @username, Email ID, or Google'
              : mode === 'signup'
              ? 'Create your Firebase account with a unique @username'
              : 'Single Owner PIN & Listed Admin access'}
          </p>
        </div>

        {/* Suspended Account Notice */}
        {suspendedMessage && (
          <div
            className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs font-semibold ${
              isDark
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <ShieldAlert size={16} className="shrink-0 mt-0.5" />
            <span>{suspendedMessage}</span>
          </div>
        )}

        {/* 3-Way Mode Switcher */}
        <div
          className={`grid grid-cols-3 gap-1 p-1 rounded-2xl border ${
            isDark ? 'bg-[#080C17] border-white/10' : 'bg-slate-100 border-slate-200'
          }`}
        >
          {(
            [
              ['signin', 'Sign In'],
              ['signup', 'Create Account'],
              ['owner', 'Owner / Admin'],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => {
                setMode(tabKey);
                setSignInError('');
                setSignUpError('');
                setOwnerError('');
                setResetNotice('');
              }}
              className={`min-h-[40px] px-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === tabKey
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ============================================================
            MODE 1: SIGN IN (@USERNAME OR EMAIL + PASSWORD)
           ============================================================ */}
        {mode === 'signin' && (
          <form onSubmit={handleSignInSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-signin-id"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Saved Name, @username, or Email ID
              </label>
              <div className="relative">
                <AtSign
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-signin-id"
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  placeholder="Saved name, @username, or email"
                  value={signInIdentifier}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setSignInIdentifier(e.target.value);
                    if (signInError) setSignInError('');
                  }}
                  disabled={userLockSec > 0 || isSigningIn || isGoogleLoading}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-4 py-3 text-base sm:text-sm font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-signin-pass"
                  className={`text-xs font-semibold ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  Password
                </label>
                <button
                  type="button"
                  disabled={isSendingReset}
                  onClick={handleForgotPassword}
                  className={`text-xs font-semibold cursor-pointer ${
                    isDark
                      ? 'text-indigo-400 hover:text-indigo-300'
                      : 'text-indigo-600 hover:text-indigo-700'
                  }`}
                >
                  {isSendingReset ? 'Sending...' : 'Forgot Password?'}
                </button>
              </div>
              <div className="relative">
                <Lock
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-signin-pass"
                  type={showSignInPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  placeholder="Enter your password"
                  value={signInPassword}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setSignInPassword(e.target.value);
                    if (signInError) setSignInError('');
                  }}
                  disabled={userLockSec > 0 || isSigningIn}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-12 py-3 text-base sm:text-sm font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
                <button
                  type="button"
                  onClick={() => setShowSignInPass((v) => !v)}
                  aria-label={showSignInPass ? 'Hide password' : 'Show password'}
                  className={`absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showSignInPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {resetNotice && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 text-xs font-semibold ${
                  isDark
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                <span>{resetNotice}</span>
              </div>
            )}

            {signInError && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 text-xs font-semibold ${
                  isDark
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{signInError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={userLockSec > 0 || isSigningIn || isGoogleLoading}
              className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSigningIn ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <div className="flex items-center gap-3">
              <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
              <span className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                or
              </span>
              <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
            </div>

            <button
              type="button"
              disabled={userLockSec > 0 || isSigningIn || isGoogleLoading}
              onClick={handleGoogleSignIn}
              className={`w-full min-h-[46px] py-2.5 px-4 rounded-2xl border font-semibold text-sm active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/15 text-slate-100'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-xs'
              }`}
            >
              {isGoogleLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                  <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                  <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
              )}
              <span>{isGoogleLoading ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>

            <p className={`text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              New here?{' '}
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`font-bold cursor-pointer ${
                  isDark ? 'text-indigo-400 hover:underline' : 'text-indigo-600 hover:underline'
                }`}
              >
                Create a unique account
              </button>
            </p>
          </form>
        )}

        {/* ============================================================
            MODE 2: CREATE ACCOUNT (UNIQUE @USERNAME + EMAIL + PASSWORD)
           ============================================================ */}
        {mode === 'signup' && (
          <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
            {/* Unique Username */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-signup-username"
                  className={`text-xs font-semibold ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  Unique Username
                </label>
                {usernameStatus !== 'idle' && (
                  <span
                    className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                      usernameStatus === 'available'
                        ? isDark
                          ? 'text-emerald-400'
                          : 'text-emerald-600'
                        : usernameStatus === 'checking'
                        ? 'text-indigo-400'
                        : isDark
                        ? 'text-rose-400'
                        : 'text-rose-600'
                    }`}
                  >
                    {usernameStatus === 'checking' && <Loader2 size={11} className="animate-spin" />}
                    {usernameStatus === 'available' && <Check size={12} />}
                    {(usernameStatus === 'taken' || usernameStatus === 'invalid') && <X size={12} />}
                    <span>{usernameMsg}</span>
                  </span>
                )}
              </div>
              <div className="relative">
                <AtSign
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-signup-username"
                  type="text"
                  required
                  maxLength={24}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  placeholder="e.g. rohit_2026"
                  value={username}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setUsername(normalizeUsername(e.target.value));
                    if (signUpError) setSignUpError('');
                  }}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-4 py-2.5 text-base sm:text-sm font-mono font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
              </div>
            </div>

            {/* Email ID */}
            <div className="space-y-1">
              <label
                htmlFor="auth-signup-email"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Email ID
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-signup-email"
                  type="email"
                  required
                  autoCapitalize="none"
                  autoComplete="email"
                  placeholder="yourname@gmail.com"
                  value={email}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (signUpError) setSignUpError('');
                  }}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-4 py-2.5 text-base sm:text-sm font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1">
              <label
                htmlFor="auth-signup-pass"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Password (min 6 characters)
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-signup-pass"
                  type={showSignUpPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  value={signUpPassword}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setSignUpPassword(e.target.value);
                    if (signUpError) setSignUpError('');
                  }}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-12 py-2.5 text-base sm:text-sm font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
                <button
                  type="button"
                  onClick={() => setShowSignUpPass((v) => !v)}
                  aria-label={showSignUpPass ? 'Hide password' : 'Show password'}
                  className={`absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showSignUpPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Display Name */}
            <div className="space-y-1">
              <label
                htmlFor="auth-signup-name"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Display Name
              </label>
              <div className="relative">
                <UserIcon
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-signup-name"
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  autoCapitalize="words"
                  autoComplete="name"
                  placeholder="Your full name"
                  value={displayName}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (signUpError) setSignUpError('');
                  }}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-4 py-2.5 text-base sm:text-sm font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
              </div>
            </div>

            {/* Compact Avatar Picker */}
            <div
              className={`p-3 rounded-2xl border space-y-2.5 ${
                isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="relative">
                    <ImageWithFallback
                      src={avatarUrl}
                      alt="Avatar"
                      fallbackText={displayName || 'U'}
                      className="w-11 h-11 rounded-full object-cover border-2 border-indigo-500/70"
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                      <Camera size={10} />
                    </span>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Profile Avatar
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isUploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-white/[0.1] border-white/15 text-indigo-300'
                      : 'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-700'
                  }`}
                >
                  {isUploadingAvatar ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Upload size={13} />
                  )}
                  <span>{isUploadingAvatar ? 'Saving...' : 'Gallery'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="sr-only"
                  aria-hidden="true"
                  tabIndex={-1}
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                {PRESET_BOT_ITEMS.map((item) => {
                  const selected = avatarUrl === item.url;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setAvatarUrl(item.url)}
                      className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? isDark
                            ? 'bg-indigo-500/20 border-indigo-400 text-white'
                            : 'bg-indigo-50 border-indigo-500 text-indigo-900'
                          : isDark
                          ? 'bg-white/[0.02] border-white/10 text-slate-400 hover:bg-white/[0.06]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <img
                        src={item.url}
                        alt={item.label}
                        className="w-8 h-8 rounded-full object-cover"
                      />
                      <span className="text-[10px] font-semibold">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {signUpError && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 text-xs font-semibold ${
                  isDark
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{signUpError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSigningUp || isGoogleLoading || usernameStatus === 'checking' || usernameStatus === 'taken'}
              className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSigningUp ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <div className="flex items-center gap-3">
              <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
              <span className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                or
              </span>
              <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
            </div>

            <button
              type="button"
              disabled={isSigningUp || isGoogleLoading}
              onClick={handleGoogleSignIn}
              className={`w-full min-h-[46px] py-2.5 px-4 rounded-2xl border font-semibold text-sm active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/15 text-slate-100'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-xs'
              }`}
            >
              {isGoogleLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                  <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                  <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
              )}
              <span>{isGoogleLoading ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>
          </form>
        )}

        {/* ============================================================
            MODE 3: SINGLE OWNER PIN / LISTED TEAM ADMIN LOGIN
           ============================================================ */}
        {mode === 'owner' && (
          <form onSubmit={handleOwnerSubmit} className="space-y-4">
            <div
              className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs ${
                isDark
                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <Crown size={16} className="shrink-0 mt-0.5 text-amber-400" />
              <span>
                Sign in with the exclusive <strong>Owner ID &amp; 4-digit password</strong> or a{' '}
                <strong>Listed Team Admin ID</strong>.
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-owner-id"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Owner ID or Team Admin ID
              </label>
              <div className="relative">
                <KeyRound
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-owner-id"
                  type="text"
                  required
                  autoCapitalize="none"
                  autoComplete="username"
                  placeholder={`Enter "${ownerConfig.ownerId || 'owner'}" or team ID`}
                  value={ownerLoginId}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setOwnerLoginId(e.target.value);
                    if (ownerError) setOwnerError('');
                  }}
                  disabled={ownerLockSec > 0 || isVerifyingOwner}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-4 py-3 text-base sm:text-sm font-semibold focus:outline-none transition-all ${inputBaseClass}`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-owner-pass"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                4-Digit Password
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  id="auth-owner-pass"
                  type={showOwnerPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  placeholder="Enter 4-digit password"
                  value={ownerPassword}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setOwnerPassword(e.target.value);
                    if (ownerError) setOwnerError('');
                  }}
                  disabled={ownerLockSec > 0 || isVerifyingOwner}
                  className={`w-full min-h-[48px] border rounded-xl pl-10 pr-12 py-3 text-base sm:text-sm font-mono tracking-wider focus:outline-none transition-all ${inputBaseClass}`}
                />
                <button
                  type="button"
                  onClick={() => setShowOwnerPass((v) => !v)}
                  aria-label={showOwnerPass ? 'Hide password' : 'Show password'}
                  className={`absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showOwnerPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {ownerLockSec > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-2">
                <ShieldAlert size={15} className="shrink-0" />
                <span>Too many wrong attempts. Retry in {ownerLockSec}s.</span>
              </div>
            )}

            {ownerError && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 text-xs font-semibold ${
                  isDark
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{ownerError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={ownerLockSec > 0 || isVerifyingOwner}
              className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-amber-600/25 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isVerifyingOwner ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Crown size={16} />
                  <span>Unlock Owner / Admin</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
