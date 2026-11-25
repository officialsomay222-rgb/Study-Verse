import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Layout,
  Lock,
  LogOut,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AccountStatus,
  GlassSettings,
  ManagedUserRole,
  OwnerConfig,
  RegisteredUserAccount,
  SuperProfileState,
} from '../types';
import {
  evaluateAccountRestriction,
  fetchAllRegisteredUsers,
  fetchGlobalOwnerConfigFromFirestore,
  formatBanTimeRemaining,
  getLastGlobalConfigWriteError,
  removeRegisteredUserAccount,
  subscribeToAllRegisteredUsers,
  updateUserRoleAndStatus,
} from '../firebase';
import { ImageWithFallback } from './ImageWithFallback';
import {
  useSafeAreaOffsets,
  useVisualViewportKeyboard,
  scrollFocusedFieldIntoView,
} from '../utils/safeArea';
import {
  clearAuthFailures,
  getLockoutRemainingMs,
  recordAuthFailure,
  verifyOwnerCredentialsLocal,
} from '../utils/security';
import { downloadBlobForAndroidAndWeb } from '../utils/downloadHelper';

export const USER_ADMIN_SESSION_KEY = 'studyverse_user_admin_session_v1';

interface UserAdminPanelProps {
  ownerConfig: OwnerConfig;
  glassSettings?: GlassSettings;
  preAuthenticatedOwner?: {
    userId: string;
    displayName: string;
  } | null;
  onSaveOwnerConfig: (config: OwnerConfig) => Promise<boolean | void> | void;
  onOwnerAuthenticated?: (nextSuper: SuperProfileState) => void;
  onOpenPortalAdmin?: () => void;
  onClose: () => void;
  isDark: boolean;
}

type RoleFilter = 'all' | 'user' | 'vip' | 'admin' | 'banned';
type SortOrder = 'newest' | 'updated' | 'name';

type BanPresetKey = '1h' | '6h' | '24h' | '3d' | '7d' | '30d' | 'permanent' | 'custom';

const BAN_DURATION_PRESETS: ReadonlyArray<{
  key: BanPresetKey;
  label: string;
  hours: number | null;
}> = [
  { key: '1h', label: '1 Hour', hours: 1 },
  { key: '6h', label: '6 Hours', hours: 6 },
  { key: '24h', label: '24 Hours', hours: 24 },
  { key: '3d', label: '3 Days', hours: 72 },
  { key: '7d', label: '7 Days', hours: 168 },
  { key: '30d', label: '30 Days', hours: 720 },
  { key: 'permanent', label: 'Permanent', hours: null },
];

interface EnrichedUserAccount extends RegisteredUserAccount {
  effectiveRole: ManagedUserRole;
  effectiveStatus: AccountStatus;
  effectiveBanUntil: number | null;
  effectiveBanReason: string;
  isActivelyBanned: boolean;
  isPermanentBan: boolean;
  banRemainingLabel: string;
  effectiveUpdatedAt: number;
}

const formatJoinedDate = (ts?: number): string => {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
};

const formatSyncTime = (ts?: number | null): string => {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleTimeString();
  }
};

const formatRelativeTime = (ts?: number): string => {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  return '';
};

interface UserDirectoryRowProps {
  account: EnrichedUserAccount;
  isDark: boolean;
  isSaving: boolean;
  isHighlighted: boolean;
  copiedKey: string | null;
  isBanEditorOpen: boolean;
  isConfirmingRemove: boolean;
  onCopy: (key: string, value: string, label: string) => void;
  onChangeRole: (account: EnrichedUserAccount, role: ManagedUserRole) => void;
  onToggleBanEditor: (uid: string | null) => void;
  onApplyBan: (
    account: EnrichedUserAccount,
    banUntil: number | null,
    banReason: string
  ) => void;
  onUnban: (account: EnrichedUserAccount) => void;
  onRequestRemove: (uid: string | null) => void;
  onConfirmRemove: (account: EnrichedUserAccount) => void;
}

const UserDirectoryRow: React.FC<UserDirectoryRowProps> = React.memo(
  ({
    account,
    isDark,
    isSaving,
    isHighlighted,
    copiedKey,
    isBanEditorOpen,
    isConfirmingRemove,
    onCopy,
    onChangeRole,
    onToggleBanEditor,
    onApplyBan,
    onUnban,
    onRequestRemove,
    onConfirmRemove,
  }) => {
    const [selectedPreset, setSelectedPreset] = useState<BanPresetKey>('24h');
    const [customHours, setCustomHours] = useState<string>('12');
    const [banReasonDraft, setBanReasonDraft] = useState<string>(account.effectiveBanReason || '');

    useEffect(() => {
      if (isBanEditorOpen) {
        setBanReasonDraft(account.effectiveBanReason || '');
      }
    }, [isBanEditorOpen, account.effectiveBanReason]);

    const isBanned = account.isActivelyBanned;
    const relativeJoined = formatRelativeTime(account.createdAt);

    const roleTextClass =
      account.effectiveRole === 'admin'
        ? isDark
          ? 'text-cyan-300'
          : 'text-cyan-700'
        : account.effectiveRole === 'vip'
        ? isDark
          ? 'text-amber-300'
          : 'text-amber-700'
        : isDark
        ? 'text-slate-400'
        : 'text-slate-600';

    const roleLabel =
      account.effectiveRole === 'admin'
        ? 'Admin'
        : account.effectiveRole === 'vip'
        ? 'VIP User'
        : 'Normal User';

    const handleSubmitBan = (e: React.FormEvent) => {
      e.preventDefault();
      let banUntil: number | null = null;
      if (selectedPreset === 'custom') {
        const hrs = Math.max(1, Math.min(8760, Math.floor(Number(customHours) || 1)));
        banUntil = Date.now() + hrs * 3_600_000;
      } else {
        const preset = BAN_DURATION_PRESETS.find((p) => p.key === selectedPreset);
        if (preset && preset.hours !== null) {
          banUntil = Date.now() + preset.hours * 3_600_000;
        } else {
          banUntil = null;
        }
      }
      onApplyBan(account, banUntil, banReasonDraft.trim().slice(0, 160));
    };

    return (
      <div
        className={`perf-list-item px-4 py-3.5 transition-colors ${
          isHighlighted
            ? isDark
              ? 'bg-emerald-500/[0.08]'
              : 'bg-emerald-50/80'
            : isBanned
            ? isDark
              ? 'bg-rose-950/15'
              : 'bg-rose-50/45'
            : isDark
            ? 'hover:bg-slate-800/35'
            : 'hover:bg-slate-50/85'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Identity & Metadata */}
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <ImageWithFallback
              src={account.avatarUrl}
              alt={account.displayName}
              fallbackText={account.displayName}
              className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              containerClassName="w-10 h-10 rounded-xl shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`font-semibold text-sm truncate ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  {account.displayName}
                </span>
                <span className={`text-xs font-semibold ${roleTextClass}`}>
                  · {roleLabel}
                </span>
                {isBanned ? (
                  <span className="text-xs font-semibold text-rose-500 inline-flex items-center gap-1 tabular-nums">
                    <span>·</span>
                    <Clock size={11} className="shrink-0" />
                    <span>
                      Banned ({account.banRemainingLabel})
                    </span>
                  </span>
                ) : (
                  <span
                    className={`text-xs font-medium ${
                      isDark ? 'text-emerald-400' : 'text-emerald-600'
                    }`}
                  >
                    · Active
                  </span>
                )}
                {isHighlighted && (
                  <span className="text-[11px] font-bold text-emerald-500">
                    · New signup
                  </span>
                )}
              </div>

              <div
                className={`mt-0.5 flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-xs ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onCopy(`u:${account.uid}`, `@${account.username}`, 'Username')
                  }
                  className={`inline-flex items-center gap-1 font-mono transition-colors cursor-pointer ${
                    isDark
                      ? 'text-indigo-300 hover:text-indigo-200'
                      : 'text-indigo-600 hover:text-indigo-700'
                  }`}
                  title="Copy @username"
                >
                  <span>@{account.username}</span>
                  {copiedKey === `u:${account.uid}` ? (
                    <Check size={11} className="text-emerald-500" />
                  ) : (
                    <Copy size={11} className="opacity-60" />
                  )}
                </button>

                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>

                <button
                  type="button"
                  onClick={() =>
                    onCopy(`e:${account.uid}`, account.email, 'Email ID')
                  }
                  className={`inline-flex items-center gap-1 truncate max-w-[240px] transition-colors cursor-pointer ${
                    isDark ? 'hover:text-slate-200' : 'hover:text-slate-800'
                  }`}
                  title="Copy email address"
                >
                  <span className="truncate">{account.email}</span>
                  {copiedKey === `e:${account.uid}` ? (
                    <Check size={11} className="text-emerald-500 shrink-0" />
                  ) : (
                    <Copy size={11} className="opacity-50 shrink-0" />
                  )}
                </button>
              </div>

              <div
                className={`mt-1 flex items-center flex-wrap gap-x-2 text-[11px] tabular-nums ${
                  isDark ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                <span>Joined {formatJoinedDate(account.createdAt)}</span>
                {relativeJoined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{relativeJoined}</span>
                  </>
                )}
                {isBanned && account.effectiveBanUntil && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-400">
                      Ends {formatJoinedDate(account.effectiveBanUntil)}
                    </span>
                  </>
                )}
              </div>

              {isBanned && account.effectiveBanReason && (
                <p
                  className={`mt-1 text-[11px] ${
                    isDark ? 'text-rose-300/90' : 'text-rose-600'
                  }`}
                >
                  Ban note: {account.effectiveBanReason}
                </p>
              )}
            </div>
          </div>

          {/* Interactive Role Switcher + Timed Ban Limit + Remove User */}
          <div className="flex items-center flex-wrap gap-2 shrink-0">
            <div
              role="group"
              aria-label={`Access tier for ${account.displayName}`}
              className={`inline-flex items-center p-0.5 rounded-xl border ${
                isDark
                  ? 'bg-[#090F1D] border-slate-800'
                  : 'bg-slate-100/90 border-slate-200'
              }`}
            >
              {(
                [
                  { id: 'user' as ManagedUserRole, label: 'Normal', icon: Sparkles },
                  { id: 'vip' as ManagedUserRole, label: 'VIP', icon: Star },
                  { id: 'admin' as ManagedUserRole, label: 'Admin', icon: ShieldCheck },
                ] as const
              ).map(({ id, label, icon: TierIcon }) => {
                const isSelected = account.effectiveRole === id;
                const activeClasses =
                  id === 'admin'
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : id === 'vip'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : isDark
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'bg-white text-slate-900 shadow-xs';
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={isSaving}
                    onClick={() => onChangeRole(account, id)}
                    className={`min-h-[36px] px-2.5 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? activeClasses
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <TierIcon size={12} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Ban / Unban Controls */}
            {isBanned ? (
              <>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onUnban(account)}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                    isDark
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                  }`}
                  title="Lift ban and restore immediate access"
                >
                  <UserCheck size={13} />
                  <span>Unban</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onToggleBanEditor(isBanEditorOpen ? null : account.uid)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                    isBanEditorOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : isDark
                      ? 'bg-transparent border-slate-700 text-slate-300 hover:border-amber-500/50 hover:text-amber-300'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400 hover:text-amber-700'
                  }`}
                  title="Change ban duration or reason"
                >
                  <Clock size={13} />
                  <span>Limit</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => onToggleBanEditor(isBanEditorOpen ? null : account.uid)}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                  isBanEditorOpen
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : isDark
                    ? 'bg-transparent border-slate-700 text-slate-300 hover:border-amber-500/50 hover:text-amber-300'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400 hover:text-amber-700'
                }`}
                title="Set timed or permanent ban limit"
              >
                <Ban size={13} />
                <span>Ban Limit</span>
              </button>
            )}

            {/* Permanent Remove User (Inline 2-Step Confirmation) */}
            {isConfirmingRemove ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onConfirmRemove(account)}
                  className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Removing...' : 'Confirm Remove'}
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onRequestRemove(null)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => onRequestRemove(account.uid)}
                className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-300 hover:bg-rose-500/20'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                }`}
                title="Permanently remove user & release @username"
              >
                <Trash2 size={13} />
                <span className="hidden sm:inline">Remove</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Timed Ban Limit Composer */}
        {isBanEditorOpen && (
          <form
            onSubmit={handleSubmitBan}
            className={`mt-3 pt-3 border-t space-y-3 ${
              isDark ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Ban size={13} className="text-amber-500" />
                <span>Set Ban Limit for @{account.username}</span>
              </div>
              <button
                type="button"
                onClick={() => onToggleBanEditor(null)}
                className={`text-xs font-medium cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {BAN_DURATION_PRESETS.map((preset) => {
                const active = selectedPreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setSelectedPreset(preset.key)}
                    className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? preset.key === 'permanent'
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-amber-500 border-amber-500 text-slate-950'
                        : isDark
                        ? 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedPreset('custom')}
                className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  selectedPreset === 'custom'
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : isDark
                    ? 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Custom Hours
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {selectedPreset === 'custom' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min={1}
                    max={8760}
                    value={customHours}
                    onChange={(e) => setCustomHours(e.target.value)}
                    aria-label="Custom ban hours"
                    className={`w-24 min-h-[38px] rounded-xl border px-3 text-xs font-mono focus:outline-none ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                        : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-600'
                    }`}
                  />
                  <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    hours
                  </span>
                </div>
              )}

              <input
                type="text"
                maxLength={160}
                value={banReasonDraft}
                onChange={(e) => setBanReasonDraft(e.target.value)}
                placeholder="Optional ban reason shown to user (e.g. Spamming, Terms violation)"
                className={`flex-1 min-h-[38px] rounded-xl border px-3 text-xs focus:outline-none ${
                  isDark
                    ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                }`}
              />

              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {isSaving ? 'Applying...' : 'Apply Ban'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }
);

UserDirectoryRow.displayName = 'UserDirectoryRow';

export const UserAdminPanel: React.FC<UserAdminPanelProps> = ({
  ownerConfig,
  glassSettings,
  preAuthenticatedOwner = null,
  onSaveOwnerConfig,
  onOwnerAuthenticated,
  onOpenPortalAdmin,
  onClose,
  isDark,
}) => {
  const { topSafePadding, bottomSafeOffset } = useSafeAreaOffsets(
    glassSettings?.navBarMode || 'auto'
  );
  const {
    keyboardInsetBottom: loginKeyboardInset,
    isKeyboardOpen: isLoginKeyboardOpen,
    visibleHeight: loginVisibleHeight,
  } = useVisualViewportKeyboard();

  const manuallyLoggedOutRef = useRef(false);

  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState<boolean>(() => {
    if (preAuthenticatedOwner) return true;
    try {
      const saved = sessionStorage.getItem(USER_ADMIN_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.authenticated === true && parsed.role === 'owner') {
          return true;
        }
      }
    } catch {
      // ignore
    }
    return false;
  });

  const [ownerUsernameLabel, setOwnerUsernameLabel] = useState<string>(
    () => preAuthenticatedOwner?.userId || ownerConfig.ownerId || 'owner'
  );

  // Sync if preAuthenticatedOwner arrives after initial mount
  useEffect(() => {
    if (preAuthenticatedOwner && !isOwnerUnlocked && !manuallyLoggedOutRef.current) {
      setIsOwnerUnlocked(true);
      setOwnerUsernameLabel(preAuthenticatedOwner.userId || ownerConfig.ownerId || 'owner');
    }
  }, [preAuthenticatedOwner, isOwnerUnlocked, ownerConfig.ownerId]);

  // Owner Sign-In Form State
  const [loginId, setLoginId] = useState(ownerConfig.ownerId || 'owner');
  const [loginPass, setLoginPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Live Users Directory State
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserAccount[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [banEditorUid, setBanEditorUid] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [recentlyJoinedUids, setRecentlyJoinedUids] = useState<string[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const knownUidsRef = useRef<Set<string>>(new Set());
  const hasInitializedSnapshotRef = useRef<boolean>(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Keep timed ban countdowns & automatic expiration fresh every 30 seconds
  useEffect(() => {
    if (!isOwnerUnlocked) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isOwnerUnlocked]);

  // Subscribe live to /users in Firestore ONLY when Owner is authenticated
  useEffect(() => {
    if (!isOwnerUnlocked) {
      hasInitializedSnapshotRef.current = false;
      knownUidsRef.current.clear();
      return;
    }

    setIsLoadingUsers(true);
    setLoadError('');

    const unsub = subscribeToAllRegisteredUsers(
      (list) => {
        if (hasInitializedSnapshotRef.current) {
          const freshAccounts = list.filter((u) => !knownUidsRef.current.has(u.uid));
          if (freshAccounts.length > 0) {
            const freshIds = freshAccounts.map((u) => u.uid);
            setRecentlyJoinedUids((prev) => Array.from(new Set([...freshIds, ...prev])));
            const latest = freshAccounts[0];
            showToast(
              freshAccounts.length === 1
                ? `New account created: @${latest.username}`
                : `${freshAccounts.length} new accounts registered`
            );
            setTimeout(() => {
              setRecentlyJoinedUids((prev) => prev.filter((id) => !freshIds.includes(id)));
            }, 14_000);
          }
        } else {
          hasInitializedSnapshotRef.current = true;
        }

        knownUidsRef.current = new Set(list.map((u) => u.uid));
        setRegisteredUsers(list);
        setLastSyncedAt(Date.now());
        setIsLoadingUsers(false);
        setLoadError('');
      },
      (err) => {
        console.error('Failed to stream registered users on /user panel:', err);
        setLoadError('Could not load live user directory from Firestore. Check connection and retry.');
        setIsLoadingUsers(false);
      }
    );

    return () => unsub();
  }, [isOwnerUnlocked, showToast]);

  const handleManualRefresh = useCallback(async () => {
    setIsLoadingUsers(true);
    setLoadError('');
    try {
      const fresh = await fetchAllRegisteredUsers();
      knownUidsRef.current = new Set(fresh.map((u) => u.uid));
      setRegisteredUsers(fresh);
      setLastSyncedAt(Date.now());
      showToast(`Synced ${fresh.length} registered account${fresh.length === 1 ? '' : 's'} from Firebase.`);
    } catch {
      setLoadError('Refresh failed. Check your internet connection or Firebase rules.');
    } finally {
      setIsLoadingUsers(false);
    }
  }, [showToast]);

  const handleOwnerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const lockoutMs = getLockoutRemainingMs('admin');
    if (lockoutMs > 0) {
      setAuthError(
        `Too many attempts. Try again in ${Math.ceil(lockoutMs / 1000)} seconds.`
      );
      return;
    }

    const cleanId = loginId.trim().toLowerCase();
    const cleanPass = loginPass.trim();
    if (!cleanId || !cleanPass) {
      setAuthError('Enter the Owner ID and 4-digit password.');
      return;
    }

    setIsVerifying(true);
    try {
      const liveCfg = (await fetchGlobalOwnerConfigFromFirestore()) || ownerConfig;
      const isValidOwner = await verifyOwnerCredentialsLocal(cleanId, cleanPass, liveCfg);
      if (isValidOwner) {
        clearAuthFailures('admin');
        manuallyLoggedOutRef.current = false;
        const resolvedId = (liveCfg.ownerId || cleanId || 'owner').toLowerCase();
        setOwnerUsernameLabel(resolvedId);
        setIsOwnerUnlocked(true);
        setLoginPass('');
        try {
          sessionStorage.setItem(
            USER_ADMIN_SESSION_KEY,
            JSON.stringify({
              authenticated: true,
              role: 'owner',
              userId: resolvedId,
              authenticatedAt: Date.now(),
            })
          );
        } catch {
          // ignore
        }
        onOwnerAuthenticated?.({
          activated: true,
          username: resolvedId,
          activatedAt: Date.now(),
        });
        return;
      }

      const failState = recordAuthFailure('admin');
      if (failState.lockedUntil > Date.now()) {
        setAuthError(
          `Incorrect Owner credentials. Locked for ${Math.ceil(
            (failState.lockedUntil - Date.now()) / 1000
          )}s.`
        );
      } else {
        setAuthError(
          'Access denied. Only the single Owner account can unlock the /user directory.'
        );
      }
    } catch {
      setAuthError('Could not verify Owner credentials. Check your internet connection.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSignOutOwner = () => {
    manuallyLoggedOutRef.current = true;
    setIsOwnerUnlocked(false);
    setLoginPass('');
    setAuthError('');
    try {
      sessionStorage.removeItem(USER_ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  // Merge live Firestore /users docs with ownerConfig.userRoles overrides & active ban evaluation
  const enrichedUsers = useMemo<EnrichedUserAccount[]>(() => {
    const rolesMap = ownerConfig.userRoles || {};
    const list: EnrichedUserAccount[] = [];
    for (const acc of registeredUsers) {
      const override = rolesMap[acc.uid];
      const rawStatus: AccountStatus = override?.status || acc.status || 'active';
      if (rawStatus === 'removed') continue;
      const rawBanUntil = override ? (override.banUntil ?? null) : (acc.banUntil ?? null);
      const rawBanReason = override?.banReason || acc.banReason || '';
      const evalRes = evaluateAccountRestriction({
        status: rawStatus,
        banUntil: rawBanUntil,
        banReason: rawBanReason,
        now: nowTick,
      });
      list.push({
        ...acc,
        effectiveRole: override?.role || acc.role || 'user',
        effectiveStatus: evalRes.isBlocked ? rawStatus : 'active',
        effectiveBanUntil: evalRes.banUntil,
        effectiveBanReason: evalRes.banReason,
        isActivelyBanned: evalRes.isBanned,
        isPermanentBan: evalRes.isPermanent,
        banRemainingLabel: evalRes.isBanned
          ? evalRes.isPermanent
            ? 'Permanent'
            : formatBanTimeRemaining(evalRes.banUntil, nowTick)
          : '',
        effectiveUpdatedAt: Math.max(acc.updatedAt || 0, override?.updatedAt || 0),
      });
    }
    return list;
  }, [registeredUsers, ownerConfig.userRoles, nowTick]);

  const counts = useMemo(() => {
    let user = 0;
    let vip = 0;
    let admin = 0;
    let banned = 0;
    let joinedToday = 0;
    const dayAgo = nowTick - 86_400_000;

    for (const acc of enrichedUsers) {
      if (acc.isActivelyBanned) {
        banned++;
      } else if (acc.effectiveRole === 'admin') {
        admin++;
      } else if (acc.effectiveRole === 'vip') {
        vip++;
      } else {
        user++;
      }
      if ((acc.createdAt || 0) >= dayAgo) {
        joinedToday++;
      }
    }
    return {
      all: enrichedUsers.length,
      user,
      vip,
      admin,
      banned,
      joinedToday,
    };
  }, [enrichedUsers, nowTick]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, '');
    const list = enrichedUsers.filter((acc) => {
      if (roleFilter === 'banned' && !acc.isActivelyBanned) return false;
      if (
        roleFilter !== 'all' &&
        roleFilter !== 'banned' &&
        (acc.isActivelyBanned || acc.effectiveRole !== roleFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        acc.username.toLowerCase().includes(q) ||
        acc.displayName.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.uid.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortOrder === 'name') {
      sorted.sort((a, b) => a.displayName.localeCompare(b.displayName));
    } else if (sortOrder === 'updated') {
      sorted.sort((a, b) => (b.effectiveUpdatedAt || 0) - (a.effectiveUpdatedAt || 0));
    } else {
      sorted.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    return sorted;
  }, [enrichedUsers, searchQuery, roleFilter, sortOrder]);

  const handleCopy = useCallback(
    (key: string, value: string, label: string) => {
      if (!value) return;
      navigator.clipboard?.writeText(value).then(() => {
        setCopiedKey(key);
        showToast(`${label} copied: ${value}`);
        setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1800);
      });
    },
    [showToast]
  );

  const handleChangeRole = useCallback(
    async (account: EnrichedUserAccount, nextRole: ManagedUserRole) => {
      if (account.effectiveRole === nextRole) return;
      setSavingUid(account.uid);
      try {
        const ok = await updateUserRoleAndStatus({
          uid: account.uid,
          role: nextRole,
          status: account.isActivelyBanned ? account.effectiveStatus : 'active',
          banUntil: account.isActivelyBanned ? account.effectiveBanUntil : null,
          banReason: account.isActivelyBanned ? account.effectiveBanReason : '',
          ownerConfig,
          onSaveOwnerConfig,
        });
        if (ok) {
          setLastSyncedAt(Date.now());
          const tierName =
            nextRole === 'admin' ? 'Admin' : nextRole === 'vip' ? 'VIP User' : 'Normal User';
          showToast(`@${account.username} updated to ${tierName}.`);
        } else {
          showToast(getLastGlobalConfigWriteError() || 'Could not update role right now.');
        }
      } finally {
        setSavingUid(null);
      }
    },
    [ownerConfig, onSaveOwnerConfig, showToast]
  );

  const handleApplyBan = useCallback(
    async (account: EnrichedUserAccount, banUntil: number | null, banReason: string) => {
      setSavingUid(account.uid);
      try {
        const ok = await updateUserRoleAndStatus({
          uid: account.uid,
          role: account.effectiveRole,
          status: 'banned',
          banUntil,
          banReason,
          ownerConfig,
          onSaveOwnerConfig,
        });
        if (ok) {
          setBanEditorUid(null);
          setLastSyncedAt(Date.now());
          const durLabel = banUntil ? formatBanTimeRemaining(banUntil) : 'Permanent';
          showToast(`@${account.username} banned (${durLabel}) & signed out.`);
        } else {
          showToast(getLastGlobalConfigWriteError() || 'Could not apply ban right now.');
        }
      } finally {
        setSavingUid(null);
      }
    },
    [ownerConfig, onSaveOwnerConfig, showToast]
  );

  const handleUnban = useCallback(
    async (account: EnrichedUserAccount) => {
      setSavingUid(account.uid);
      try {
        const ok = await updateUserRoleAndStatus({
          uid: account.uid,
          role: account.effectiveRole,
          status: 'active',
          banUntil: null,
          banReason: '',
          ownerConfig,
          onSaveOwnerConfig,
        });
        if (ok) {
          setBanEditorUid((prev) => (prev === account.uid ? null : prev));
          setLastSyncedAt(Date.now());
          showToast(`@${account.username} unbanned — access restored.`);
        } else {
          showToast(getLastGlobalConfigWriteError() || 'Could not unban account.');
        }
      } finally {
        setSavingUid(null);
      }
    },
    [ownerConfig, onSaveOwnerConfig, showToast]
  );

  const handleConfirmRemoveUser = useCallback(
    async (account: EnrichedUserAccount) => {
      setSavingUid(account.uid);
      try {
        const ok = await removeRegisteredUserAccount({
          uid: account.uid,
          username: account.username,
          ownerConfig,
          onSaveOwnerConfig,
        });
        if (ok) {
          setConfirmRemoveUid(null);
          setBanEditorUid((prev) => (prev === account.uid ? null : prev));
          setRegisteredUsers((prev) => prev.filter((u) => u.uid !== account.uid));
          setLastSyncedAt(Date.now());
          showToast(`Removed @${account.username} & released username.`);
        } else {
          showToast(getLastGlobalConfigWriteError() || 'Could not remove account right now.');
        }
      } finally {
        setSavingUid(null);
      }
    },
    [ownerConfig, onSaveOwnerConfig, showToast]
  );

  const handleExportCsv = useCallback(() => {
    const header = [
      'Display Name',
      'Username',
      'Email',
      'Role',
      'Status',
      'Ban Until',
      'Ban Reason',
      'Joined ISO',
      'UID',
    ];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = enrichedUsers.map((u) =>
      [
        u.displayName,
        `@${u.username}`,
        u.email,
        u.effectiveRole.toUpperCase(),
        u.isActivelyBanned ? 'BANNED' : 'ACTIVE',
        u.isActivelyBanned
          ? u.effectiveBanUntil
            ? new Date(u.effectiveBanUntil).toISOString()
            : 'PERMANENT'
          : '',
        u.isActivelyBanned ? u.effectiveBanReason : '',
        new Date(u.createdAt || Date.now()).toISOString(),
        u.uid,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    void downloadBlobForAndroidAndWeb(blob, `StudyVerse_Users_${Date.now()}.csv`);
    showToast(`Exported ${enrichedUsers.length} accounts to CSV.`);
  }, [enrichedUsers, showToast]);

  // Estimate Firebase Spark 1 GiB usage accurately from actual loaded docs
  const storageSummary = useMemo(() => {
    const approxBytes = enrichedUsers.reduce((sum, u) => {
      const avatarBytes = u.avatarUrl?.startsWith('data:') ? u.avatarUrl.length : 120;
      return sum + 550 + avatarBytes;
    }, 0);
    const mb = approxBytes / (1024 * 1024);
    const pct = Math.min(100, (mb / 1024) * 100);
    return {
      usedLabel: mb < 0.1 ? `${Math.max(1, Math.round(approxBytes / 1024))} KB` : `${mb.toFixed(2)} MB`,
      pctLabel: pct < 0.1 ? '<0.1%' : `${pct.toFixed(1)}%`,
      barWidth: Math.max(pct, enrichedUsers.length > 0 ? 1.5 : 0),
    };
  }, [enrichedUsers]);

  // =========================================================================
  // 1. STRICT OWNER-ONLY SIGN-IN GATE (/user)
  // =========================================================================
  if (!isOwnerUnlocked) {
    return (
      <div
        style={{
          paddingTop: topSafePadding,
          paddingBottom:
            loginKeyboardInset > 0 ? `${loginKeyboardInset + 16}px` : bottomSafeOffset,
          minHeight:
            isLoginKeyboardOpen && loginVisibleHeight > 0
              ? `${loginVisibleHeight}px`
              : undefined,
        }}
        className={`min-h-[100dvh] flex items-center justify-center px-4 py-8 font-sans overflow-y-auto ${
          isDark ? 'bg-[#090D16] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
        }`}
      >
        <div
          className={`w-full max-w-md rounded-2xl border p-6 sm:p-8 space-y-6 ${
            isDark
              ? 'bg-[#0F172A] border-slate-800'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                  isDark
                    ? 'bg-amber-500/10 border-amber-500/25 text-amber-400'
                    : 'bg-amber-50 border-amber-200 text-amber-600'
                }`}
              >
                <Crown size={19} />
              </div>
              <div>
                <p
                  className={`text-[11px] font-mono uppercase tracking-wider ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  /user · Owner Console
                </p>
                <h1 className="text-lg font-bold tracking-tight">User Directory</h1>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'border-slate-800 text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft size={14} />
              <span>Portal</span>
            </button>
          </div>

          <p
            className={`text-xs leading-relaxed ${
              isDark ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            This directory displays every account created in StudyVerse in real time. Sign in
            with the single <span className="font-semibold">Owner ID</span> and{' '}
            <span className="font-semibold">4-digit password</span> to view accounts and manage
            Normal, VIP, and Admin roles.
          </p>

          <form onSubmit={handleOwnerLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="user-admin-owner-id"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Owner ID
              </label>
              <input
                id="user-admin-owner-id"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={loginId}
                onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                onChange={(e) => {
                  setLoginId(e.target.value);
                  setAuthError('');
                }}
                placeholder="owner"
                className={`w-full min-h-[44px] rounded-xl border px-3.5 text-sm font-mono focus:outline-none transition-colors ${
                  isDark
                    ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-600'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="user-admin-owner-pass"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Owner Password
              </label>
              <div className="relative">
                <input
                  id="user-admin-owner-pass"
                  type={showPass ? 'text' : 'password'}
                  inputMode="numeric"
                  value={loginPass}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setLoginPass(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="Enter 4-digit password"
                  className={`w-full min-h-[44px] rounded-xl border pl-3.5 pr-11 text-sm font-mono tracking-widest focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                    isDark
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  isDark
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <Lock size={15} />
              <span>{isVerifying ? 'Verifying Owner...' : 'Unlock User Directory'}</span>
            </button>
          </form>

          <div
            className={`pt-3 border-t text-[11px] flex items-center justify-between ${
              isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-500'
            }`}
          >
            <span>Restricted to Owner only</span>
            <span className="font-mono">RBAC Protected</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. OWNER-ONLY LIVE USER DIRECTORY DASHBOARD (/user)
  // =========================================================================
  return (
    <div
      style={{ paddingBottom: bottomSafeOffset }}
      className={`min-h-[100dvh] font-sans ${
        isDark ? 'bg-[#090D16] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Top Bar (3-Zone Clean SaaS Header) */}
      <header
        style={{ paddingTop: topSafePadding }}
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark
            ? 'bg-[#090D16]/90 border-slate-800/90'
            : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          {/* Left: Back + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to StudyVerse"
              className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft size={16} />
            </button>

            <div className="min-w-0">
              <div
                className={`text-[11px] font-medium flex items-center gap-1.5 truncate ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span>StudyVerse</span>
                <span>/</span>
                <span className="font-mono text-indigo-500 dark:text-indigo-400">/user</span>
                <span>·</span>
                <span className="truncate">Owner @{ownerUsernameLabel}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Registered Accounts
              </h1>
            </div>
          </div>

          {/* Right: 2 Primary Actions + Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            {onOpenPortalAdmin && (
              <button
                type="button"
                onClick={onOpenPortalAdmin}
                className={`min-h-[40px] px-3 sm:px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#0F172A] border-slate-800 text-slate-200 hover:border-slate-700 hover:text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Layout size={14} />
                <span className="hidden sm:inline">Portal Admin</span>
                <span className="sm:hidden">/admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={enrichedUsers.length === 0}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-45 ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-200 hover:border-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="Export directory as CSV"
            >
              <Download size={14} />
              <span className="hidden md:inline">Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleSignOutOwner}
              aria-label="Lock User Directory"
              title="Lock / Sign Out of /user"
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-400 hover:border-rose-500/40 hover:text-rose-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-rose-300 hover:text-rose-600'
              }`}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {/* Toast feedback */}
        {toastMessage && (
          <div
            role="status"
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-lg flex items-center gap-2 max-w-[90vw] ${
              isDark
                ? 'bg-[#0F172A] border-indigo-500/40 text-slate-100'
                : 'bg-slate-900 border-slate-800 text-white'
            }`}
          >
            <Check size={14} className="text-emerald-400 shrink-0" />
            <span className="truncate">{toastMessage}</span>
          </div>
        )}

        {/* Single-Elevation 4-Column KPI Grid */}
        <section
          aria-label="Account summary metrics"
          className={`rounded-2xl border grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x ${
            isDark
              ? 'bg-[#0F172A] border-slate-800 divide-slate-800'
              : 'bg-white border-slate-200 divide-slate-200'
          }`}
        >
          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-medium ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Total Accounts
              </span>
              <Users size={15} className="text-indigo-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                {counts.all}
              </span>
              {counts.joinedToday > 0 && (
                <span className="text-xs font-semibold text-emerald-500 tabular-nums">
                  +{counts.joinedToday} (24h)
                </span>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-medium ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Normal Users
              </span>
              <Sparkles size={15} className="text-slate-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                {counts.user}
              </span>
              <span
                className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}
              >
                Selected modules
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-medium ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                VIP Users
              </span>
              <Star size={15} className="text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                {counts.vip}
              </span>
              <span
                className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}
              >
                Full modules
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-medium ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Admins &amp; Banned
              </span>
              <ShieldCheck size={15} className="text-cyan-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight">
                {counts.admin}
              </span>
              <span
                className={`text-xs ${
                  counts.banned > 0
                    ? 'text-rose-500 font-semibold'
                    : isDark
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                · {counts.banned} banned
              </span>
            </div>
          </div>
        </section>

        {/* Firestore Storage Capacity & Real-Time Sync Line */}
        <section
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark
              ? 'bg-[#0F172A] border-slate-800'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <HardDrive size={15} className="text-cyan-500 shrink-0" />
            <span className="font-semibold whitespace-nowrap">Firebase Cloud:</span>
            <span
              className={`truncate tabular-nums ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {storageSummary.usedLabel} / 1 GiB ({storageSummary.pctLabel}) · 50,000 monthly active Auth users
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`w-28 h-1.5 rounded-full overflow-hidden ${
                isDark ? 'bg-slate-800' : 'bg-slate-200'
              }`}
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                style={{ width: `${storageSummary.barWidth}%` }}
              />
            </div>
            <span
              className={`text-[11px] font-medium whitespace-nowrap tabular-nums ${
                loadError
                  ? 'text-rose-400'
                  : isLoadingUsers
                  ? isDark
                    ? 'text-amber-300'
                    : 'text-amber-600'
                  : isDark
                  ? 'text-emerald-400'
                  : 'text-emerald-600'
              }`}
            >
              {loadError
                ? 'Sync error'
                : isLoadingUsers
                ? 'Syncing...'
                : lastSyncedAt
                ? `Synced · ${formatSyncTime(lastSyncedAt)}`
                : 'Synced'}
            </span>
          </div>
        </section>

        {/* Directory Table / List Container */}
        <section
          className={`rounded-2xl border overflow-hidden ${
            isDark
              ? 'bg-[#0F172A] border-slate-800'
              : 'bg-white border-slate-200'
          }`}
        >
          {/* Search + Segmented Role Filters + Sort + Refresh Toolbar */}
          <div
            className={`p-3.5 sm:p-4 border-b flex flex-col gap-3 ${
              isDark ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              {/* Search */}
              <div className="relative flex-1">
                <Search
                  size={15}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${
                    isDark ? 'text-slate-500' : 'text-slate-400'
                  }`}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by @username, name, email, or UID..."
                  className={`w-full min-h-[40px] rounded-xl border pl-9 pr-9 text-xs sm:text-sm focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-600'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Sort + Refresh */}
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Sort accounts"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold focus:outline-none cursor-pointer ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-slate-200 focus:border-indigo-500'
                      : 'bg-white border-slate-200 text-slate-700 focus:border-indigo-600'
                  }`}
                >
                  <option value="newest">Newest first</option>
                  <option value="updated">Recently updated</option>
                  <option value="name">Name (A–Z)</option>
                </select>

                <button
                  type="button"
                  onClick={handleManualRefresh}
                  disabled={isLoadingUsers}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-slate-200 hover:border-slate-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw size={13} className={isLoadingUsers ? 'animate-spin' : ''} />
                  <span>{isLoadingUsers ? 'Syncing' : 'Refresh'}</span>
                </button>
              </div>
            </div>

            {/* Segmented Filter Row */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className={`inline-flex items-center p-0.5 rounded-xl border overflow-x-auto max-w-full ${
                  isDark
                    ? 'bg-[#090D16] border-slate-800'
                    : 'bg-slate-100 border-slate-200'
                }`}
              >
                {(
                  [
                    { id: 'all' as RoleFilter, label: 'All', count: counts.all },
                    { id: 'user' as RoleFilter, label: 'Normal', count: counts.user },
                    { id: 'vip' as RoleFilter, label: 'VIP', count: counts.vip },
                    { id: 'admin' as RoleFilter, label: 'Admins', count: counts.admin },
                    { id: 'banned' as RoleFilter, label: 'Banned', count: counts.banned },
                  ] as const
                ).map((tab) => {
                  const active = roleFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRoleFilter(tab.id)}
                      className={`min-h-[34px] px-3 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                        active
                          ? isDark
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-slate-900 shadow-xs'
                          : isDark
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={active ? 'opacity-90' : 'opacity-60'}>
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span
                className={`text-xs tabular-nums ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Showing {filteredUsers.length} of {counts.all}
              </span>
            </div>
          </div>

          {/* Error Banner */}
          {loadError && (
            <div
              role="alert"
              className={`px-4 py-3 border-b flex items-center justify-between gap-3 text-xs ${
                isDark
                  ? 'bg-rose-500/10 border-slate-800 text-rose-300'
                  : 'bg-rose-50 border-slate-200 text-rose-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <ShieldAlert size={15} className="shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="font-semibold underline whitespace-nowrap cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Rows: Loading Skeleton | Empty State | Populated Directory */}
          {isLoadingUsers && enrichedUsers.length === 0 ? (
            <div
              className={`divide-y ${
                isDark ? 'divide-slate-800' : 'divide-slate-200'
              }`}
            >
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="px-4 py-4 flex items-center justify-between gap-4 animate-pulse"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <div
                      className={`w-10 h-10 rounded-xl ${
                        isDark ? 'bg-slate-800' : 'bg-slate-200'
                      }`}
                    />
                    <div className="space-y-2 flex-1 max-w-xs">
                      <div
                        className={`h-3.5 w-36 rounded ${
                          isDark ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      />
                      <div
                        className={`h-3 w-52 rounded ${
                          isDark ? 'bg-slate-800/70' : 'bg-slate-100'
                        }`}
                      />
                    </div>
                  </div>
                  <div
                    className={`h-9 w-44 rounded-xl hidden sm:block ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  />
                </div>
              ))}
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-3">
              <div
                className={`w-12 h-12 rounded-2xl mx-auto border flex items-center justify-center ${
                  isDark
                    ? 'bg-[#090D16] border-slate-800 text-slate-400'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <UserPlus size={20} />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold">
                  {counts.all === 0
                    ? 'No registered user accounts yet'
                    : 'No accounts match your filter'}
                </h2>
                <p
                  className={`text-xs max-w-sm mx-auto leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {counts.all === 0
                    ? 'As soon as anyone creates an account in StudyVerse, their profile, @username, and email will appear here automatically.'
                    : 'Try clearing your search query or switching the role filter back to All.'}
                </p>
              </div>
              {(searchQuery || roleFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setRoleFilter('all');
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div
              className={`divide-y ${
                isDark ? 'divide-slate-800/90' : 'divide-slate-200'
              }`}
            >
              {filteredUsers.map((account) => (
                <UserDirectoryRow
                  key={account.uid}
                  account={account}
                  isDark={isDark}
                  isSaving={savingUid === account.uid}
                  isHighlighted={recentlyJoinedUids.includes(account.uid)}
                  copiedKey={copiedKey}
                  isBanEditorOpen={banEditorUid === account.uid}
                  isConfirmingRemove={confirmRemoveUid === account.uid}
                  onCopy={handleCopy}
                  onChangeRole={handleChangeRole}
                  onToggleBanEditor={(uid) => {
                    setBanEditorUid(uid);
                    if (uid) setConfirmRemoveUid(null);
                  }}
                  onApplyBan={handleApplyBan}
                  onUnban={handleUnban}
                  onRequestRemove={(uid) => {
                    setConfirmRemoveUid(uid);
                    if (uid) setBanEditorUid(null);
                  }}
                  onConfirmRemove={handleConfirmRemoveUser}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default UserAdminPanel;
