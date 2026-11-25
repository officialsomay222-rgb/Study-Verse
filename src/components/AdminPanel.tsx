import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  AccountStatus,
  AppModule,
  ChatMessage,
  ChatUserProfile,
  GlassSettings,
  ManagedUserRole,
  OwnerConfig,
  RegisteredUserAccount,
  SubSectionItem,
  TeamMemberAccount,
  AdminRole,
} from '../types';
import { ChatMediaAttachment } from './ChatMediaAttachment';
import { downloadBlobForAndroidAndWeb } from '../utils/downloadHelper';
import { compressImageFileLightweight } from '../utils/imageProcessor';
import {
  Plus,
  Trash2,
  Edit2,
  Check,
  CheckCheck,
  ArrowLeft,
  Link as LinkIcon,
  Layout,
  Crown,
  Sparkles,
  Shield,
  ShieldAlert,
  Lock,
  Unlock,
  Upload,
  Key,
  Eye,
  EyeOff,
  AlertCircle,
  Copy,
  ArrowUp,
  ArrowDown,
  Download,
  FileUp,
  Globe,
  Database,
  Layers,
  X,
  Users,
  Search,
  LogOut,
  UserCheck,
  UserX,
  Bot,
  Book,
  PlaySquare,
  GraduationCap,
  Video,
  Film,
  Tv,
  Tag,
  Music,
  MessageCircle,
  HelpCircle,
  RotateCcw,
  CheckCircle2,
  Pin,
  PinOff,
  Send,
  Star,
  ShieldCheck,
  HardDrive,
  Ban,
  Clock,
} from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';
import {
  deleteChatHistory,
  evaluateAccountRestriction,
  fetchAllChatUsersFromServer,
  fetchAllRegisteredUsers,
  fetchGlobalOwnerConfigFromFirestore,
  formatBanTimeRemaining,
  getLastGlobalConfigWriteError,
  getTeamAdminChatId,
  isAuthorizedDirectChatUser,
  isTeamAdminChatId,
  markDirectChatAsRead,
  removeRegisteredUserAccount,
  saveGlobalConfigToFirestore,
  sendDirectChatMessage,
  subscribeToAllChatUsers,
  subscribeToAllRegisteredUsers,
  subscribeToChatMessages,
  togglePinChatUser,
  updateUserRoleAndStatus,
} from '../firebase';
import {
  useSafeAreaOffsets,
  useVisualViewportKeyboard,
  scrollFocusedFieldIntoView,
} from '../utils/safeArea';
import {
  clearAuthFailures,
  DEFAULT_OWNER_PASSWORD_HASH,
  getLockoutRemainingMs,
  hashCredential,
  recordAuthFailure,
  sanitizeOwnerConfigForPublicSync,
  sanitizeUrl,
  validateStrongPassword,
  verifyOwnerCredentialsLocal,
  verifyTeamCredentialsLocal,
} from '../utils/security';

interface AdminPanelProps {
  modules: AppModule[];
  ownerConfig: OwnerConfig;
  glassSettings?: GlassSettings;
  preAuthenticatedSession?: {
    role: AdminRole;
    userId: string;
    displayName: string;
  } | null;
  onSaveModules: (modules: AppModule[]) => Promise<boolean | void> | void;
  onSaveOwnerConfig: (config: OwnerConfig) => Promise<boolean | void> | void;
  onResetDefaults: () => void;
  onOpenUserAdmin?: () => void;
  onClose: () => void;
  isDark: boolean;
}

interface AdminSession {
  authenticated: boolean;
  role: AdminRole;
  userId: string;
  displayName: string;
  token?: string;
}

export const ADMIN_SESSION_STORAGE_KEY = 'studyverse_admin_session_v2';
const SESSION_STORAGE_KEY = ADMIN_SESSION_STORAGE_KEY;

const MODULE_PRESETS = [
  {
    name: 'Direct Chat',
    desc: 'Message Owner directly & get live replies',
    tag: 'CHAT',
    tagBg: 'bg-[#5B63E6]',
    url: '',
    imageUrl: '',
  },
  {
    name: 'Physics Wallah',
    desc: 'Access PW Premium Lectures & Batches',
    tag: 'PW STUDY',
    tagBg: 'bg-[#3156E3]',
    url: 'https://pwthor.live/study/batches',
    imageUrl: '',
  },
  {
    name: 'Telegram Community',
    desc: 'Join our official discussion & updates hub',
    tag: 'COMMUNITY',
    tagBg: 'bg-[#0EA5E9]',
    url: 'https://t.me/',
    imageUrl: '',
  },
  {
    name: 'YouTube Lectures',
    desc: 'Watch high-yield video courses & revision',
    tag: 'VIDEO',
    tagBg: 'bg-[#EF4444]',
    url: 'https://youtube.com',
    imageUrl: '',
  },
  {
    name: 'Study Materials Drive',
    desc: 'Download notes, formulas & question banks',
    tag: 'NOTES',
    tagBg: 'bg-[#10B981]',
    url: 'https://drive.google.com',
    imageUrl: '',
  },
];

const TAG_COLOR_OPTIONS = [
  { label: 'Indigo', value: 'bg-[#5B63E6]' },
  { label: 'Blue', value: 'bg-[#3156E3]' },
  { label: 'Cyan', value: 'bg-[#0EA5E9]' },
  { label: 'Emerald', value: 'bg-[#10B981]' },
  { label: 'Rose', value: 'bg-[#EF4444]' },
  { label: 'Amber', value: 'bg-[#F59E0B]' },
  { label: 'Purple', value: 'bg-[#9333EA]' },
];

const ICON_BG_OPTIONS = [
  { label: 'Slate', value: 'bg-[#1A1D27] text-white' },
  { label: 'Indigo', value: 'bg-indigo-600 text-white' },
  { label: 'Blue', value: 'bg-blue-600 text-white' },
  { label: 'Cyan', value: 'bg-gradient-to-br from-indigo-500 to-cyan-500 text-white' },
  { label: 'Emerald', value: 'bg-emerald-600 text-white' },
  { label: 'Rose', value: 'bg-rose-600 text-white' },
  { label: 'Amber', value: 'bg-amber-500 text-white' },
  { label: 'Purple', value: 'bg-purple-600 text-white' },
];

const ICON_CHOICES = [
  { name: 'Sparkles', label: 'Sparkles', Icon: Sparkles },
  { name: 'Bot', label: 'Bot', Icon: Bot },
  { name: 'Book', label: 'Book', Icon: Book },
  { name: 'PlaySquare', label: 'Batch', Icon: PlaySquare },
  { name: 'GraduationCap', label: 'Course', Icon: GraduationCap },
  { name: 'Globe', label: 'Web', Icon: Globe },
  { name: 'Video', label: 'Video', Icon: Video },
  { name: 'Film', label: 'Film', Icon: Film },
  { name: 'Tv', label: 'TV', Icon: Tv },
  { name: 'Tag', label: 'Tag', Icon: Tag },
  { name: 'Music', label: 'Music', Icon: Music },
  { name: 'MessageCircle', label: 'Chat', Icon: MessageCircle },
  { name: 'HelpCircle', label: 'Help', Icon: HelpCircle },
] as const;

const QUOTE_PRESETS = [
  {
    quote: 'Small daily improvements over time lead to stunning results.',
    author: 'Robin Sharma',
  },
  {
    quote: 'Discipline is choosing between what you want now and what you want most.',
    author: 'Abraham Lincoln',
  },
  {
    quote: 'Consistency beats intensity when building mastery step by step.',
    author: 'StudyVerse Official',
  },
];

const getAdminIconComponent = (iconName?: string) => {
  const matched = ICON_CHOICES.find((c) => c.name === iconName);
  return matched ? matched.Icon : Sparkles;
};

const normalizeUserUrl = (raw?: string): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
  ) {
    return sanitizeUrl(trimmed);
  }
  return sanitizeUrl(`https://${trimmed}`);
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  modules,
  ownerConfig,
  glassSettings,
  preAuthenticatedSession = null,
  onSaveModules,
  onSaveOwnerConfig,
  onResetDefaults,
  onOpenUserAdmin,
  onClose,
  isDark,
}) => {
  const { topSafePadding, bottomSafeOffset } = useSafeAreaOffsets(
    glassSettings?.navBarMode || 'auto'
  );
  const manuallyLoggedOutRef = useRef(false);
  // Authentication & Role Session State
  const [session, setSession] = useState<AdminSession | null>(() => {
    if (preAuthenticatedSession) {
      return {
        authenticated: true,
        role: preAuthenticatedSession.role,
        userId: preAuthenticatedSession.userId,
        displayName: preAuthenticatedSession.displayName,
      };
    }
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.authenticated && (parsed.role === 'owner' || parsed.role === 'team')) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  useEffect(() => {
    if (preAuthenticatedSession && !session && !manuallyLoggedOutRef.current) {
      setSession({
        authenticated: true,
        role: preAuthenticatedSession.role,
        userId: preAuthenticatedSession.userId,
        displayName: preAuthenticatedSession.displayName,
      });
    }
  }, [preAuthenticatedSession, session]);
  const {
    isKeyboardOpen: isLoginKeyboardOpen,
    keyboardInsetBottom: loginKeyboardInset,
    visibleHeight: loginVisibleHeight,
  } = useVisualViewportKeyboard(!session || !session.authenticated);

  // Login Form State
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginLockSeconds, setLoginLockSeconds] = useState(0);

  useEffect(() => {
    const syncLock = () => {
      const rem = getLockoutRemainingMs('admin');
      setLoginLockSeconds(rem > 0 ? Math.ceil(rem / 1000) : 0);
    };
    syncLock();
    const timer = setInterval(syncLock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Active Workspace Tab (Team members / Promoted Admins are strictly locked to 'modules')
  const [activeSubTab, setActiveSubTab] = useState<'modules' | 'users' | 'chats' | 'team' | 'owner' | 'settings'>('modules');
  const currentRole: AdminRole = session?.role || 'team';
  const effectiveTab = currentRole === 'owner' ? activeSubTab : 'modules';

  // Owner-Only Registered Users & Roles Management State
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserAccount[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersLastSyncedAt, setUsersLastSyncedAt] = useState<number | null>(null);
  const [usersLoadError, setUsersLoadError] = useState<string>('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'user' | 'vip' | 'admin' | 'banned'>('all');
  const [updatingUserUid, setUpdatingUserUid] = useState<string | null>(null);
  const [banEditorUserUid, setBanEditorUserUid] = useState<string | null>(null);
  const [banDurationPreset, setBanDurationPreset] = useState<'1h' | '6h' | '24h' | '3d' | '7d' | '30d' | 'permanent' | 'custom'>('24h');
  const [banCustomHours, setBanCustomHours] = useState<string>('12');
  const [banReasonInput, setBanReasonInput] = useState<string>('');
  const [confirmRemoveUserUid, setConfirmRemoveUserUid] = useState<string | null>(null);
  const [usersNowTick, setUsersNowTick] = useState<number>(() => Date.now());

  // Search & filter for modules
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'all' | 'normal' | 'sub' | 'direct' | 'chat'>('all');

  // Owner Profile & Credentials State
  const [ownerName, setOwnerName] = useState(ownerConfig.name);
  const [ownerAvatarUrl, setOwnerAvatarUrl] = useState(ownerConfig.avatarUrl);
  const [ownerTitle, setOwnerTitle] = useState(ownerConfig.title);
  const [ownerBio, setOwnerBio] = useState(ownerConfig.bio);
  const [quote, setQuote] = useState(ownerConfig.quote);
  const [quoteAuthor, setQuoteAuthor] = useState(ownerConfig.quoteAuthor);
  const [customOwnerId, setCustomOwnerId] = useState(ownerConfig.ownerId || 'owner');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [ownerCredentialError, setOwnerCredentialError] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync local form state if ownerConfig updates externally (e.g., Reset to Defaults or initial cloud sync)
  useEffect(() => {
    setOwnerName(ownerConfig.name || '');
    setOwnerAvatarUrl(ownerConfig.avatarUrl || '');
    setOwnerTitle(ownerConfig.title || '');
    setOwnerBio(ownerConfig.bio || '');
    setQuote(ownerConfig.quote || '');
    setQuoteAuthor(ownerConfig.quoteAuthor || '');
    setCustomOwnerId(ownerConfig.ownerId || 'owner');
  }, [
    ownerConfig.name,
    ownerConfig.avatarUrl,
    ownerConfig.title,
    ownerConfig.bio,
    ownerConfig.quote,
    ownerConfig.quoteAuthor,
    ownerConfig.ownerId,
  ]);

  // Team Member Creation & Management State
  const teamMembers: TeamMemberAccount[] = Array.isArray(ownerConfig.teamMembers)
    ? ownerConfig.teamMembers
    : [];
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberUserId, setNewMemberUserId] = useState('');
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [teamError, setTeamError] = useState('');
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);
  const [lastCreatedCreds, setLastCreatedCreds] = useState<{
    id: string;
    userId: string;
    password: string;
  } | null>(null);
  const [resetPasswordMemberId, setResetPasswordMemberId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetPasswordError, setResetPasswordError] = useState('');

  // Two-step inline delete/reset confirmations (avoids window.confirm traps on iframes/WebViews)
  const [confirmDeleteModuleId, setConfirmDeleteModuleId] = useState<number | null>(null);
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<number | null>(null);
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Owner-Only Chats Management State (Verified Listed Admins)
  const [adminChatUsersFirestore, setAdminChatUsersFirestore] = useState<ChatUserProfile[]>([]);
  const [adminPinBusyId, setAdminPinBusyId] = useState<string | null>(null);
  const [confirmDeleteAdminChatId, setConfirmDeleteAdminChatId] = useState<string | null>(null);
  const [isDeletingAdminChat, setIsDeletingAdminChat] = useState(false);
  const [activeAdminChatId, setActiveAdminChatId] = useState<string | null>(null);
  const [adminThreadMessages, setAdminThreadMessages] = useState<ChatMessage[]>([]);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [isSyncingChats, setIsSyncingChats] = useState(false);

  // Module Modal State
  const [isAddingModule, setIsAddingModule] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState<number | null>(null);
  const [moduleForm, setModuleForm] = useState<{
    name: string;
    desc: string;
    tag: string;
    tagBg: string;
    iconName: string;
    iconBg: string;
    url: string;
    imageUrl: string;
    normalUserVisible: boolean;
  }>({
    name: '',
    desc: '',
    tag: 'NEW',
    tagBg: 'bg-[#5B63E6]',
    iconName: 'Sparkles',
    iconBg: 'bg-[#1A1D27] text-white',
    url: '',
    imageUrl: '',
    normalUserVisible: false,
  });

  // Sub-Sections Modal State
  const [managingSubSectionsModuleId, setManagingSubSectionsModuleId] = useState<number | null>(null);
  const [isAddingSubSection, setIsAddingSubSection] = useState(false);
  const [editingSubSectionId, setEditingSubSectionId] = useState<number | null>(null);
  const [subSectionForm, setSubSectionForm] = useState<{
    name: string;
    desc: string;
    tag: string;
    tagBg: string;
    iconName: string;
    iconBg: string;
    url: string;
    imageUrl: string;
    normalUserVisible: boolean;
  }>({
    name: '',
    desc: '',
    tag: 'SUB',
    tagBg: 'bg-[#5B63E6]',
    iconName: 'Sparkles',
    iconBg: 'bg-indigo-600 text-white',
    url: '',
    imageUrl: '',
    normalUserVisible: false,
  });

  // Status & Sync State
  const [copySuccess, setCopySuccess] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // File Input Refs
  const ownerAvatarFileRef = useRef<HTMLInputElement>(null);
  const moduleImageFileRef = useRef<HTMLInputElement>(null);
  const subSectionImageFileRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 3500);
  };

  const syncModulesWithFeedback = async (nextModules: AppModule[], successMsg: string) => {
    const res = await onSaveModules(nextModules);
    if (res === false) {
      showToast(getLastGlobalConfigWriteError() || 'Saved locally, but Cloud Firestore sync failed.');
      return false;
    }
    showToast(successMsg);
    return true;
  };

  const syncOwnerWithFeedback = async (nextOwner: OwnerConfig, successMsg: string) => {
    const res = await onSaveOwnerConfig(nextOwner);
    if (res === false) {
      showToast(getLastGlobalConfigWriteError() || 'Saved locally, but Cloud Firestore sync failed.');
      return false;
    }
    showToast(successMsg);
    return true;
  };

  // Filtered Modules
  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return modules.filter((m) => {
      const subCount = Array.isArray(m.subSections) ? m.subSections.length : 0;
      const isChatMod =
        m.id === 1 ||
        m.iconName === 'MessageCircle' ||
        m.name.toLowerCase().includes('direct chat');

      if (moduleFilter === 'normal' && (!m.normalUserVisible || isChatMod)) return false;
      if (moduleFilter === 'sub' && subCount === 0) return false;
      if (moduleFilter === 'direct' && (subCount > 0 || !m.url)) return false;
      if (moduleFilter === 'chat' && !isChatMod) return false;

      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.desc.toLowerCase().includes(q) ||
        m.tag.toLowerCase().includes(q)
      );
    });
  }, [modules, moduleSearch, moduleFilter]);

  const normalVisibleModuleCount = useMemo(
    () =>
      modules.filter(
        (m) =>
          m.normalUserVisible === true &&
          !(
            m.id === 1 ||
            m.iconName === 'MessageCircle' ||
            m.name.toLowerCase().includes('direct chat')
          )
      ).length,
    [modules]
  );

  const totalSubSections = useMemo(
    () => modules.reduce((acc, m) => acc + (Array.isArray(m.subSections) ? m.subSections.length : 0), 0),
    [modules]
  );

  const activeTeamCount = useMemo(
    () => teamMembers.filter((m) => m.active).length,
    [teamMembers]
  );

  // Live subscription to Registered Users (Owner only, active on Users & Chats tabs)
  useEffect(() => {
    if (
      !session?.authenticated ||
      currentRole !== 'owner' ||
      (effectiveTab !== 'users' && effectiveTab !== 'chats')
    ) {
      return;
    }
    let cancelled = false;
    setIsLoadingUsers(true);
    setUsersLoadError('');
    const unsub = subscribeToAllRegisteredUsers(
      (users) => {
        if (!cancelled) {
          setRegisteredUsers(users);
          setUsersLastSyncedAt(Date.now());
          setUsersLoadError('');
          setIsLoadingUsers(false);
        }
      },
      () => {
        if (!cancelled) {
          setUsersLoadError('Could not stream users from Firebase. Tap Refresh to retry.');
          setIsLoadingUsers(false);
        }
      }
    );
    const tickTimer = window.setInterval(() => setUsersNowTick(Date.now()), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(tickTimer);
      unsub();
    };
  }, [session?.authenticated, currentRole, effectiveTab]);

  const getEffectiveUserRole = (u: RegisteredUserAccount): ManagedUserRole => {
    const ov = ownerConfig.userRoles?.[u.uid];
    if (ov && (ov.role === 'user' || ov.role === 'vip' || ov.role === 'admin')) {
      return ov.role;
    }
    return u.role || 'user';
  };

  const getUserRestrictionInfo = (u: RegisteredUserAccount) => {
    const ov = ownerConfig.userRoles?.[u.uid];
    return evaluateAccountRestriction({
      status: ov?.status || u.status || 'active',
      banUntil: ov ? (ov.banUntil ?? null) : (u.banUntil ?? null),
      banReason: ov?.banReason || u.banReason || '',
      now: usersNowTick,
    });
  };

  const visibleRegisteredUsers = useMemo(() => {
    return registeredUsers.filter((u) => {
      const ov = ownerConfig.userRoles?.[u.uid];
      return (ov?.status || u.status) !== 'removed';
    });
  }, [registeredUsers, ownerConfig.userRoles]);

  const userRoleCounts = useMemo(() => {
    const counts = { all: visibleRegisteredUsers.length, user: 0, vip: 0, admin: 0, banned: 0 };
    visibleRegisteredUsers.forEach((u) => {
      const role = getEffectiveUserRole(u);
      const restriction = getUserRestrictionInfo(u);
      if (restriction.isBanned) {
        counts.banned += 1;
      } else {
        counts[role] += 1;
      }
    });
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleRegisteredUsers, ownerConfig.userRoles, usersNowTick]);

  const filteredRegisteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase().replace(/^@/, '');
    return visibleRegisteredUsers.filter((u) => {
      const role = getEffectiveUserRole(u);
      const restriction = getUserRestrictionInfo(u);
      if (userRoleFilter === 'banned' && !restriction.isBanned) return false;
      if (
        userRoleFilter !== 'all' &&
        userRoleFilter !== 'banned' &&
        (restriction.isBanned || role !== userRoleFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleRegisteredUsers, ownerConfig.userRoles, userSearch, userRoleFilter, usersNowTick]);

  const handleRefreshRegisteredUsers = async () => {
    if (currentRole !== 'owner') return;
    setIsLoadingUsers(true);
    setUsersLoadError('');
    try {
      const list = await fetchAllRegisteredUsers();
      setRegisteredUsers(list);
      setUsersLastSyncedAt(Date.now());
      showToast(`Synced ${list.length} registered account${list.length === 1 ? '' : 's'} from Firebase.`);
    } catch {
      setUsersLoadError('Failed to refresh user accounts from Firebase.');
      showToast('Failed to refresh user accounts.');
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleChangeUserRole = async (
    targetUser: RegisteredUserAccount,
    nextRole: ManagedUserRole
  ) => {
    if (currentRole !== 'owner' || updatingUserUid === targetUser.uid) return;
    const restriction = getUserRestrictionInfo(targetUser);
    setUpdatingUserUid(targetUser.uid);
    const ok = await updateUserRoleAndStatus({
      uid: targetUser.uid,
      role: nextRole,
      status: restriction.isBanned ? 'banned' : 'active',
      banUntil: restriction.isBanned ? restriction.banUntil : null,
      banReason: restriction.isBanned ? restriction.banReason : '',
      ownerConfig,
      onSaveOwnerConfig,
    });
    setUpdatingUserUid(null);
    if (ok) {
      setUsersLastSyncedAt(Date.now());
      const roleLabel =
        nextRole === 'vip' ? 'VIP User' : nextRole === 'admin' ? 'Admin' : 'Normal User';
      showToast(`Updated @${targetUser.username} to ${roleLabel}!`);
    } else {
      showToast(getLastGlobalConfigWriteError() || 'Could not update user role.');
    }
  };

  const handleApplyUserBan = async (targetUser: RegisteredUserAccount) => {
    if (currentRole !== 'owner' || updatingUserUid === targetUser.uid) return;
    const currentRoleVal = getEffectiveUserRole(targetUser);
    const presetHoursMap: Record<string, number | null> = {
      '1h': 1,
      '6h': 6,
      '24h': 24,
      '3d': 72,
      '7d': 168,
      '30d': 720,
      permanent: null,
    };
    let banUntil: number | null = null;
    if (banDurationPreset === 'custom') {
      const hrs = Math.max(1, Math.min(8760, Math.floor(Number(banCustomHours) || 1)));
      banUntil = Date.now() + hrs * 3_600_000;
    } else {
      const hrs = presetHoursMap[banDurationPreset];
      banUntil = hrs !== null ? Date.now() + hrs * 3_600_000 : null;
    }

    setUpdatingUserUid(targetUser.uid);
    const ok = await updateUserRoleAndStatus({
      uid: targetUser.uid,
      role: currentRoleVal,
      status: 'banned',
      banUntil,
      banReason: banReasonInput.trim().slice(0, 160),
      ownerConfig,
      onSaveOwnerConfig,
    });
    setUpdatingUserUid(null);
    if (ok) {
      setBanEditorUserUid(null);
      setBanReasonInput('');
      setUsersLastSyncedAt(Date.now());
      showToast(
        `Banned @${targetUser.username} (${
          banUntil ? formatBanTimeRemaining(banUntil) : 'Permanent'
        }).`
      );
    } else {
      showToast(getLastGlobalConfigWriteError() || 'Could not apply ban right now.');
    }
  };

  const handleUnbanUser = async (targetUser: RegisteredUserAccount) => {
    if (currentRole !== 'owner' || updatingUserUid === targetUser.uid) return;
    const currentRoleVal = getEffectiveUserRole(targetUser);
    setUpdatingUserUid(targetUser.uid);
    const ok = await updateUserRoleAndStatus({
      uid: targetUser.uid,
      role: currentRoleVal,
      status: 'active',
      banUntil: null,
      banReason: '',
      ownerConfig,
      onSaveOwnerConfig,
    });
    setUpdatingUserUid(null);
    if (ok) {
      setBanEditorUserUid((prev) => (prev === targetUser.uid ? null : prev));
      setUsersLastSyncedAt(Date.now());
      showToast(`Unbanned @${targetUser.username} — access restored.`);
    } else {
      showToast(getLastGlobalConfigWriteError() || 'Could not unban account.');
    }
  };

  const handleConfirmRemoveRegisteredUser = async (targetUser: RegisteredUserAccount) => {
    if (currentRole !== 'owner' || updatingUserUid === targetUser.uid) return;
    setUpdatingUserUid(targetUser.uid);
    const ok = await removeRegisteredUserAccount({
      uid: targetUser.uid,
      username: targetUser.username,
      ownerConfig,
      onSaveOwnerConfig,
    });
    setUpdatingUserUid(null);
    if (ok) {
      setConfirmRemoveUserUid(null);
      setBanEditorUserUid((prev) => (prev === targetUser.uid ? null : prev));
      setRegisteredUsers((prev) => prev.filter((item) => item.uid !== targetUser.uid));
      setUsersLastSyncedAt(Date.now());
      showToast(`Removed @${targetUser.username} & released username.`);
    } else {
      showToast(getLastGlobalConfigWriteError() || 'Could not remove user account.');
    }
  };

  // Handle Login (Strict ID + 4-Digit+ Password with Brute-Force Protection via Cloud Firestore)
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    const lockRem = getLockoutRemainingMs('admin');
    if (lockRem > 0) {
      const sec = Math.ceil(lockRem / 1000);
      setLoginLockSeconds(sec);
      setLoginError(`Too many failed attempts. Locked for ${sec}s.`);
      return;
    }

    const rawId = loginId.trim().toLowerCase();
    const rawPass = loginPassword.trim();

    if (!rawId || !rawPass) {
      setLoginError('Both Login ID and Password are required.');
      return;
    }

    setIsLoggingIn(true);

    let authResult: {
      role: AdminRole;
      userId: string;
      displayName: string;
    } | null = null;

    // Pull latest authoritative Owner & Team credentials from Cloud Firestore (falls back cleanly to prop ownerConfig)
    let activeOwnerConfig = ownerConfig;
    try {
      const remoteOwner = await fetchGlobalOwnerConfigFromFirestore();
      if (remoteOwner) {
        activeOwnerConfig = remoteOwner;
      }
    } catch {
      // use hydrated ownerConfig if offline
    }

    const activeTeamList = Array.isArray(activeOwnerConfig.teamMembers)
      ? activeOwnerConfig.teamMembers
      : teamMembers;

    const ownerMatch = await verifyOwnerCredentialsLocal(rawId, rawPass, activeOwnerConfig);
    if (ownerMatch) {
      authResult = {
        role: 'owner',
        userId: (activeOwnerConfig.ownerId || 'owner').trim().toLowerCase(),
        displayName: activeOwnerConfig.name || 'Owner',
      };
    } else {
      const matchedMember = await verifyTeamCredentialsLocal(rawId, rawPass, activeTeamList);
      if (matchedMember) {
        if (matchedMember.active === false) {
          setLoginError('Your team account is currently paused by the Owner.');
          setIsLoggingIn(false);
          return;
        }
        authResult = {
          role: 'team',
          userId: matchedMember.userId,
          displayName: matchedMember.name || matchedMember.userId,
        };
      }
    }

    setIsLoggingIn(false);

    if (!authResult) {
      const failInfo = recordAuthFailure('admin');
      if (failInfo.lockedUntil > Date.now()) {
        const sec = Math.ceil((failInfo.lockedUntil - Date.now()) / 1000);
        setLoginLockSeconds(sec);
        setLoginError(`Too many wrong attempts. Locked for ${sec}s.`);
      } else {
        const left = Math.max(0, 5 - failInfo.failures);
        setLoginError(
          left > 0
            ? `Invalid Login ID or Password (${left} attempt${left === 1 ? '' : 's'} before cooldown).`
            : 'Invalid Login ID or Password.'
        );
      }
      return;
    }

    clearAuthFailures('admin');
    const newSession: AdminSession = {
      authenticated: true,
      role: authResult.role,
      userId: authResult.userId,
      displayName: authResult.displayName,
    };
    setSession(newSession);
    if (authResult.role === 'team') {
      setActiveSubTab('modules');
    }
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
    setLoginPassword('');
  };

  const handleLogout = () => {
    manuallyLoggedOutRef.current = true;
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem('admin_authenticated');
    setSession(null);
    setLoginPassword('');
    setLoginError('');
  };

  // High performance native DCT Compression (compact thumbnails to stay well within Firestore 1MB config/global doc)
  const compressImage = async (file: File): Promise<string> => {
    const out = await compressImageFileLightweight(file, {
      maxDimension: 320,
      quality: 0.56,
      maxBytes: 55_000,
    });
    if (!out) {
      throw new Error('Could not process image.');
    }
    return out;
  };

  const handleOwnerAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) {
      if (inputEl) inputEl.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast('Selected photo is too large (max 20MB).');
      if (inputEl) inputEl.value = '';
      return;
    }
    try {
      const compressedBase64 = await compressImage(file);
      setOwnerAvatarUrl(compressedBase64);
    } catch (err) {
      console.error(err);
      showToast('Failed to process image.');
    } finally {
      if (inputEl) inputEl.value = '';
    }
  };

  const handleModuleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) {
      if (inputEl) inputEl.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast('Selected image is too large (max 20MB).');
      if (inputEl) inputEl.value = '';
      return;
    }
    try {
      const compressedBase64 = await compressImage(file);
      setModuleForm((prev) => ({ ...prev, imageUrl: compressedBase64 }));
    } catch (err) {
      console.error(err);
      showToast('Failed to process image.');
    } finally {
      if (inputEl) inputEl.value = '';
    }
  };

  const handleSubSectionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) {
      if (inputEl) inputEl.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast('Selected image is too large (max 20MB).');
      if (inputEl) inputEl.value = '';
      return;
    }
    try {
      const compressedBase64 = await compressImage(file);
      setSubSectionForm((prev) => ({ ...prev, imageUrl: compressedBase64 }));
    } catch (err) {
      console.error(err);
      showToast('Failed to process sub-section image.');
    } finally {
      if (inputEl) inputEl.value = '';
    }
  };

  // Save Owner Profile & Credentials (Owner Only - Enforces 4+ Digit Hashed Password)
  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentRole !== 'owner') return;
    setOwnerCredentialError('');

    const prevOwnerId = (ownerConfig.ownerId || 'owner').trim().toLowerCase();
    const cleanOwnerId = customOwnerId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'owner';
    const rawNewPass = newAdminPin.trim();

    let nextHash = ownerConfig.ownerPasswordHash || DEFAULT_OWNER_PASSWORD_HASH;
    if (cleanOwnerId !== prevOwnerId && !rawNewPass) {
      setOwnerCredentialError('Enter your 4+ digit password to confirm changing Owner Login ID.');
      return;
    }

    if (rawNewPass) {
      const check = validateStrongPassword(rawNewPass);
      if (!check.valid) {
        setOwnerCredentialError(check.reason || 'Password must be at least 4 digits/characters.');
        return;
      }
      nextHash = await hashCredential(cleanOwnerId, rawNewPass);
    }

    const updated: OwnerConfig = sanitizeOwnerConfigForPublicSync({
      ...ownerConfig,
      name: ownerName.trim() || ownerConfig.name,
      avatarUrl: ownerAvatarUrl,
      title: ownerTitle.trim(),
      bio: ownerBio.trim(),
      quote: quote.trim(),
      quoteAuthor: quoteAuthor.trim(),
      ownerId: cleanOwnerId,
      ownerPasswordHash: nextHash,
      teamMembers,
    });

    if (session && session.role === 'owner' && session.userId !== cleanOwnerId) {
      const nextSession: AdminSession = { ...session, userId: cleanOwnerId };
      setSession(nextSession);
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      } catch {
        // ignore
      }
    }

    setCustomOwnerId(cleanOwnerId);
    setNewAdminPin('');
    const ok = await syncOwnerWithFeedback(updated, 'Owner settings saved & synced live!');
    if (ok) {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    }
  };

  // Team Management Handlers (Owner Only - Enforces 4+ Digit/Char Hashed Passwords)
  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentRole !== 'owner') return;
    setTeamError('');

    const cleanUserId = newMemberUserId.trim().toLowerCase().replace(/\s+/g, '');
    const cleanPass = newMemberPassword.trim();
    const cleanName = newMemberName.trim() || cleanUserId;

    if (!cleanUserId || !cleanPass) {
      setTeamError('Both Login ID and Password are required.');
      return;
    }

    const strength = validateStrongPassword(cleanPass);
    if (!strength.valid) {
      setTeamError(strength.reason || 'Team password must be at least 4 digits/characters.');
      return;
    }

    const ownerIdCheck = (ownerConfig.ownerId || 'owner').trim().toLowerCase();
    if (cleanUserId === ownerIdCheck || cleanUserId === 'owner' || cleanUserId === 'admin') {
      setTeamError('This ID is reserved for the Owner. Choose a unique Team ID.');
      return;
    }

    if (teamMembers.some((m) => m.userId.toLowerCase() === cleanUserId)) {
      setTeamError('A team member with this Login ID already exists.');
      return;
    }

    const passwordHash = await hashCredential(cleanUserId, cleanPass);
    const newId = `team_${Date.now()}`;
    const newAccount: TeamMemberAccount = {
      id: newId,
      userId: cleanUserId,
      passwordHash,
      name: cleanName,
      active: true,
      createdAt: Date.now(),
    };

    const updatedMembers = [...teamMembers, newAccount];
    setLastCreatedCreds({ id: newId, userId: cleanUserId, password: cleanPass });
    setNewMemberName('');
    setNewMemberUserId('');
    setNewMemberPassword('');
    await syncOwnerWithFeedback(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      }),
      `Team account @${cleanUserId} created & synced!`
    );
  };

  const handleToggleTeamMemberActive = (id: string) => {
    if (currentRole !== 'owner') return;
    const updatedMembers = teamMembers.map((m) =>
      m.id === id ? { ...m, active: !m.active } : m
    );
    void syncOwnerWithFeedback(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      }),
      'Team member status updated & synced!'
    );
  };

  const handleDeleteTeamMember = (id: string, name: string) => {
    if (currentRole !== 'owner') return;
    const updatedMembers = teamMembers.filter((m) => m.id !== id);
    setConfirmDeleteMemberId(null);
    if (resetPasswordMemberId === id) {
      setResetPasswordMemberId(null);
      setResetPasswordValue('');
    }
    void syncOwnerWithFeedback(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      }),
      `Removed ${name} from team & synced.`
    );
  };

  const handleResetTeamMemberPassword = async (member: TeamMemberAccount) => {
    if (currentRole !== 'owner') return;
    setResetPasswordError('');
    const cleanPass = resetPasswordValue.trim();
    const strength = validateStrongPassword(cleanPass);
    if (!strength.valid) {
      setResetPasswordError(strength.reason || 'Password must be at least 4 digits/characters.');
      return;
    }
    const passwordHash = await hashCredential(member.userId, cleanPass);
    const updatedMembers = teamMembers.map((m) =>
      m.id === member.id ? { ...m, passwordHash } : m
    );
    setLastCreatedCreds({
      id: member.id,
      userId: member.userId,
      password: cleanPass,
    });
    setResetPasswordMemberId(null);
    setResetPasswordValue('');
    await syncOwnerWithFeedback(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      }),
      `Password updated & synced for @${member.userId}.`
    );
  };

  const activeTeamMembersForChat = useMemo(
    () =>
      (ownerConfig.teamMembers || []).filter(
        (m) => m.active !== false && Boolean(getTeamAdminChatId(m.userId))
      ),
    [ownerConfig.teamMembers]
  );

  const promotedAdminUsersForChat = useMemo(
    () =>
      visibleRegisteredUsers.filter(
        (u) =>
          getEffectiveUserRole(u) === 'admin' &&
          !getUserRestrictionInfo(u).isBlocked &&
          Boolean(getTeamAdminChatId(u.username))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleRegisteredUsers, ownerConfig.userRoles, usersNowTick]
  );

  const adminChatRoomIds = useMemo(
    () =>
      Array.from(
        new Set([
          ...activeTeamMembersForChat.map((m) => getTeamAdminChatId(m.userId)),
          ...promotedAdminUsersForChat.map((u) => getTeamAdminChatId(u.username)),
        ].filter(Boolean))
      ),
    [activeTeamMembersForChat, promotedAdminUsersForChat]
  );

  // Owner-Only Chats Subscription (doomloaded: only active when Owner opens 'chats' tab)
  useEffect(() => {
    if (!session?.authenticated || currentRole !== 'owner' || effectiveTab !== 'chats') {
      return;
    }

    let cancelled = false;
    setIsSyncingChats(true);
    setActiveAdminChatId((prev) =>
      prev && isAuthorizedDirectChatUser(prev) ? prev : adminChatRoomIds[0] || null
    );

    const unsubUsers = subscribeToAllChatUsers(
      (users) => {
        if (!cancelled) {
          setAdminChatUsersFirestore(users);
          setIsSyncingChats(false);
        }
      },
      () => {
        if (!cancelled) {
          setIsSyncingChats(false);
        }
      },
      adminChatRoomIds
    );

    return () => {
      cancelled = true;
      unsubUsers();
    };
  }, [session?.authenticated, currentRole, effectiveTab, adminChatRoomIds]);

  // Active Chat Thread Subscription inside Owner Chats Tab
  useEffect(() => {
    if (
      !session?.authenticated ||
      currentRole !== 'owner' ||
      effectiveTab !== 'chats' ||
      !activeAdminChatId
    ) {
      setAdminThreadMessages([]);
      return;
    }

    const unsubThread = subscribeToChatMessages(activeAdminChatId, (msgs) => {
      setAdminThreadMessages(msgs);
      if (document.visibilityState === 'visible') {
        const latestPeerMsgAt = msgs.reduce(
          (max, m) => (m.senderRole === 'user' && m.createdAt > max ? m.createdAt : max),
          0
        );
        void markDirectChatAsRead(activeAdminChatId, 'admin', latestPeerMsgAt);
      }
    });

    const onVisChange = () => {
      if (document.visibilityState === 'visible' && activeAdminChatId) {
        void markDirectChatAsRead(activeAdminChatId, 'admin');
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      unsubThread();
    };
  }, [session?.authenticated, currentRole, effectiveTab, activeAdminChatId]);

  const mergedAdminChatUsers = useMemo(() => {
    const merged = adminChatUsersFirestore.filter((u) =>
      isAuthorizedDirectChatUser(u.userId)
    );
    const byId = new Map<string, ChatUserProfile>();
    merged.forEach((u) => byId.set(u.userId, u));

    activeTeamMembersForChat.forEach((member) => {
      const chatId = getTeamAdminChatId(member.userId);
      if (!chatId) return;
      if (!byId.has(chatId)) {
        byId.set(chatId, {
          userId: chatId,
          name: member.name || member.userId,
          avatarUrl: '',
          hasSetName: true,
          createdAt: member.createdAt || 1,
          updatedAt: member.createdAt || 1,
        });
      }
    });

    promotedAdminUsersForChat.forEach((u) => {
      const chatId = getTeamAdminChatId(u.username);
      if (!chatId) return;
      if (!byId.has(chatId)) {
        byId.set(chatId, {
          userId: chatId,
          name: u.displayName || u.username,
          avatarUrl: u.avatarUrl || '',
          hasSetName: true,
          createdAt: u.createdAt || 1,
          updatedAt: u.updatedAt || 1,
        });
      }
    });

    return Array.from(byId.values()).sort((a, b) => {
      if (Boolean(a.pinnedByAdmin) !== Boolean(b.pinnedByAdmin)) {
        return a.pinnedByAdmin ? -1 : 1;
      }
      if (a.pinnedByAdmin && b.pinnedByAdmin) {
        return (b.pinnedAt || 0) - (a.pinnedAt || 0);
      }
      if (Boolean(a.isOnline) !== Boolean(b.isOnline)) {
        return a.isOnline ? -1 : 1;
      }
      return (
        Math.max(b.lastMessageAt || 0, b.updatedAt || 0) -
        Math.max(a.lastMessageAt || 0, a.updatedAt || 0)
      );
    });
  }, [adminChatUsersFirestore, activeTeamMembersForChat, promotedAdminUsersForChat]);

  const activeAdminChatUser = useMemo(
    () =>
      mergedAdminChatUsers.find((u) => u.userId === activeAdminChatId) ||
      mergedAdminChatUsers[0] ||
      null,
    [mergedAdminChatUsers, activeAdminChatId]
  );

  const totalAdminUnreadCount = useMemo(
    () => mergedAdminChatUsers.reduce((acc, u) => acc + (u.unreadByAdmin || 0), 0),
    [mergedAdminChatUsers]
  );

  const handleAdminRefreshChats = async () => {
    if (currentRole !== 'owner') return;
    setIsSyncingChats(true);
    try {
      const fsUsers = await fetchAllChatUsersFromServer(adminChatRoomIds);
      setAdminChatUsersFirestore(fsUsers);
      showToast('1-on-1 Firebase chat synced!');
    } catch {
      showToast('Failed to sync chat.');
    } finally {
      setIsSyncingChats(false);
    }
  };

  const handleAdminTogglePinChat = async (user: ChatUserProfile) => {
    if (currentRole !== 'owner' || adminPinBusyId === user.userId) return;
    const nextPinned = !user.pinnedByAdmin;
    setAdminPinBusyId(user.userId);
    try {
      await togglePinChatUser(user.userId, nextPinned);
      setAdminChatUsersFirestore((prev) =>
        prev.map((u) =>
          u.userId === user.userId
            ? { ...u, pinnedByAdmin: nextPinned, pinnedAt: nextPinned ? Date.now() : 0 }
            : u
        )
      );
      showToast(nextPinned ? `Pinned ${user.name}'s chat to top!` : `Unpinned ${user.name}`);
    } catch {
      showToast('Could not update pin state.');
    } finally {
      setAdminPinBusyId(null);
    }
  };

  const handleAdminDeleteChat = async (chatId: string) => {
    if (currentRole !== 'owner' || isDeletingAdminChat) return;
    setIsDeletingAdminChat(true);
    try {
      await deleteChatHistory({
        chatId,
        mode: 'sender_clear',
        ownerToken: session?.token,
      });
      setAdminChatUsersFirestore((prev) =>
        prev.map((u) =>
          u.userId === chatId
            ? {
                ...u,
                lastMessageText: '',
                lastMessageAt: 0,
                unreadByAdmin: 0,
                unreadByUser: 0,
                updatedAt: Date.now(),
              }
            : u
        )
      );
      setAdminThreadMessages([]);
      setConfirmDeleteAdminChatId(null);
      showToast('Chat messages deleted · Chat kept.');
    } catch {
      showToast('Failed to delete chat messages.');
    } finally {
      setIsDeletingAdminChat(false);
    }
  };

  const handleAdminSendQuickReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      currentRole !== 'owner' ||
      !activeAdminChatId ||
      !adminReplyText.trim()
    ) {
      return;
    }
    const textToSend = adminReplyText.trim();
    setAdminReplyText('');
    void sendDirectChatMessage({
      chatId: activeAdminChatId,
      text: textToSend,
      senderName: ownerConfig.name || 'Owner',
      senderRole: 'admin',
      onDeliveryResult: (ok) => {
        if (!ok) {
          showToast('Saved locally — will sync when connection returns.');
        }
      },
    }).catch(() => {
      showToast('Failed to send reply.');
    });
  };

  const handleCopyMemberCredentials = (userId: string, pass?: string, idKey?: string) => {
    const shareText = pass
      ? `StudyVerse Team Editor Access\nLogin ID: ${userId}\nPassword: ${pass}\nAccess Scope: Home Page Modules & Sub-Sections`
      : `StudyVerse Team Editor Access\nLogin ID: ${userId}\nAccess Scope: Home Page Modules & Sub-Sections`;
    navigator.clipboard.writeText(shareText).then(() => {
      setCopiedMemberId(idKey || userId);
      setTimeout(() => setCopiedMemberId(null), 2500);
    });
  };

  // Module CRUD & Reordering (Available to Owner & Team)
  const handleAddOrUpdateModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleForm.name.trim()) return;

    const safeModuleUrl = normalizeUserUrl(moduleForm.url);

    let updatedModules: AppModule[];
    if (editingModuleId !== null) {
      updatedModules = modules.map((m) => {
        if (m.id === editingModuleId) {
          const hasSubSections = Array.isArray(m.subSections) && m.subSections.length > 0;
          return {
            ...m,
            name: moduleForm.name.trim(),
            desc: moduleForm.desc.trim(),
            tag: moduleForm.tag.trim() || 'MODULE',
            tagBg: moduleForm.tagBg,
            iconName: moduleForm.iconName || m.iconName || 'Sparkles',
            iconBg: moduleForm.iconBg || m.iconBg || 'bg-[#1A1D27] text-white',
            url: hasSubSections ? '' : safeModuleUrl,
            imageUrl: moduleForm.imageUrl.trim(),
            normalUserVisible: Boolean(moduleForm.normalUserVisible),
          };
        }
        return m;
      });
    } else {
      const newModule: AppModule = {
        id: Date.now(),
        name: moduleForm.name.trim(),
        desc: moduleForm.desc.trim() || 'New Study Module',
        tag: moduleForm.tag.trim() || 'NEW',
        tagBg: moduleForm.tagBg || 'bg-[#5B63E6]',
        iconName: moduleForm.iconName || 'Sparkles',
        iconBg: moduleForm.iconBg || 'bg-[#1A1D27] text-white',
        url: safeModuleUrl,
        imageUrl: moduleForm.imageUrl.trim(),
        normalUserVisible: Boolean(moduleForm.normalUserVisible),
        subSections: [],
      };
      updatedModules = [...modules, newModule];
    }

    const wasEditing = editingModuleId !== null;
    setModuleForm({
      name: '',
      desc: '',
      tag: 'NEW',
      tagBg: 'bg-[#5B63E6]',
      iconName: 'Sparkles',
      iconBg: 'bg-[#1A1D27] text-white',
      url: '',
      imageUrl: '',
      normalUserVisible: false,
    });
    setIsAddingModule(false);
    setEditingModuleId(null);
    void syncModulesWithFeedback(
      updatedModules,
      wasEditing ? 'Module updated & synced live!' : 'New module added & synced live!'
    );
  };

  const handleToggleModuleNormalVisibility = (mod: AppModule) => {
    const nextVisible = !Boolean(mod.normalUserVisible);
    const updated = modules.map((m) =>
      m.id === mod.id ? { ...m, normalUserVisible: nextVisible } : m
    );
    void syncModulesWithFeedback(
      updated,
      nextVisible
        ? `"${mod.name.replace(/\n/g, ' ')}" is now visible to Normal Users.`
        : `"${mod.name.replace(/\n/g, ' ')}" is now VIP & Admin only.`
    );
  };

  const handleDuplicateModule = (mod: AppModule) => {
    const baseId = Date.now();
    const clonedSubs: SubSectionItem[] = Array.isArray(mod.subSections)
      ? mod.subSections.map((sub, idx) => ({
          ...sub,
          id: baseId + idx + 1,
        }))
      : [];
    const cloned: AppModule = {
      ...mod,
      id: baseId,
      name: `${mod.name.replace(/\n/g, ' ')} Copy`,
      subSections: clonedSubs,
    };
    const index = modules.findIndex((m) => m.id === mod.id);
    const updated = [...modules];
    updated.splice(index >= 0 ? index + 1 : updated.length, 0, cloned);
    void syncModulesWithFeedback(updated, `Duplicated "${mod.name.replace(/\n/g, ' ')}" & synced.`);
  };

  const handleDeleteModule = (id: number) => {
    if (currentRole !== 'owner') {
      setConfirmDeleteModuleId(null);
      showToast('Only the Owner can delete modules. Admins can create & edit only.');
      return;
    }
    const filtered = modules.filter((m) => m.id !== id);
    if (managingSubSectionsModuleId === id) {
      setManagingSubSectionsModuleId(null);
    }
    setConfirmDeleteModuleId(null);
    void syncModulesWithFeedback(filtered, 'Module deleted & synced.');
  };

  const handleMoveModule = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= modules.length) return;

    const copy = [...modules];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;

    void syncModulesWithFeedback(copy, 'Module order updated & synced.');
  };

  const startEditModule = (mod: AppModule) => {
    setEditingModuleId(mod.id);
    setModuleForm({
      name: mod.name,
      desc: mod.desc,
      tag: mod.tag,
      tagBg: mod.tagBg || 'bg-[#5B63E6]',
      iconName: mod.iconName || 'Sparkles',
      iconBg: mod.iconBg || 'bg-[#1A1D27] text-white',
      url: mod.url || '',
      imageUrl: mod.imageUrl || '',
      normalUserVisible: Boolean(mod.normalUserVisible),
    });
    setIsAddingModule(true);
  };

  // Sub-Sections CRUD & Reorder Handlers
  const managingModule =
    managingSubSectionsModuleId !== null
      ? modules.find((m) => m.id === managingSubSectionsModuleId) || null
      : null;

  const handleAddOrUpdateSubSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingModule || !subSectionForm.name.trim()) return;

    const safeSubUrl = normalizeUserUrl(subSectionForm.url);

    const currentSubs: SubSectionItem[] = Array.isArray(managingModule.subSections)
      ? managingModule.subSections
      : [];

    let updatedSubs: SubSectionItem[];
    if (editingSubSectionId !== null) {
      updatedSubs = currentSubs.map((sub) => {
        if (sub.id === editingSubSectionId) {
          return {
            ...sub,
            name: subSectionForm.name.trim(),
            desc: subSectionForm.desc.trim(),
            tag: subSectionForm.tag.trim() || 'SUB',
            tagBg: subSectionForm.tagBg,
            iconName: subSectionForm.iconName || sub.iconName || managingModule.iconName || 'Sparkles',
            iconBg: subSectionForm.iconBg || sub.iconBg || managingModule.iconBg || 'bg-indigo-600 text-white',
            url: safeSubUrl,
            imageUrl: subSectionForm.imageUrl.trim(),
            normalUserVisible: Boolean(subSectionForm.normalUserVisible),
          };
        }
        return sub;
      });
    } else {
      const newSub: SubSectionItem = {
        id: Date.now(),
        name: subSectionForm.name.trim(),
        desc: subSectionForm.desc.trim() || '',
        tag: subSectionForm.tag.trim() || 'SUB',
        tagBg: subSectionForm.tagBg || 'bg-[#5B63E6]',
        iconName: subSectionForm.iconName || managingModule.iconName || 'Sparkles',
        iconBg: subSectionForm.iconBg || managingModule.iconBg || 'bg-indigo-600 text-white',
        url: safeSubUrl,
        imageUrl: subSectionForm.imageUrl.trim(),
        normalUserVisible: Boolean(subSectionForm.normalUserVisible),
      };
      updatedSubs = [...currentSubs, newSub];
    }

    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, url: '', subSections: updatedSubs } : m
    );
    setSubSectionForm({
      name: '',
      desc: '',
      tag: 'SUB',
      tagBg: managingModule.tagBg || 'bg-[#5B63E6]',
      iconName: managingModule.iconName || 'Sparkles',
      iconBg: managingModule.iconBg || 'bg-indigo-600 text-white',
      url: '',
      imageUrl: '',
      normalUserVisible: false,
    });
    setIsAddingSubSection(false);
    setEditingSubSectionId(null);
    void syncModulesWithFeedback(updatedModules, 'Sub-section saved & synced live!');
  };

  const handleToggleSubSectionNormalVisibility = (sub: SubSectionItem) => {
    if (!managingModule) return;
    const nextVisible = !Boolean(sub.normalUserVisible);
    const currentSubs = Array.isArray(managingModule.subSections) ? managingModule.subSections : [];
    const updatedSubs = currentSubs.map((item) =>
      item.id === sub.id ? { ...item, normalUserVisible: nextVisible } : item
    );
    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, subSections: updatedSubs } : m
    );
    void syncModulesWithFeedback(
      updatedModules,
      nextVisible
        ? `"${sub.name.replace(/\n/g, ' ')}" unlocked for Normal Users.`
        : `"${sub.name.replace(/\n/g, ' ')}" set to VIP & Admin only.`
    );
  };

  const handleDuplicateSubSection = (sub: SubSectionItem) => {
    if (!managingModule) return;
    const currentSubs = Array.isArray(managingModule.subSections) ? [...managingModule.subSections] : [];
    const idx = currentSubs.findIndex((s) => s.id === sub.id);
    const cloned: SubSectionItem = {
      ...sub,
      id: Date.now() + Math.floor(Math.random() * 1000) + 1,
      name: `${sub.name.replace(/\n/g, ' ')} Copy`,
    };
    currentSubs.splice(idx >= 0 ? idx + 1 : currentSubs.length, 0, cloned);
    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, url: '', subSections: currentSubs } : m
    );
    void syncModulesWithFeedback(updatedModules, `Duplicated "${sub.name.replace(/\n/g, ' ')}" & synced.`);
  };

  const handleDeleteSubSection = (subId: number) => {
    if (currentRole !== 'owner') {
      setConfirmDeleteSubId(null);
      showToast('Only the Owner can delete sub-sections. Admins can create & edit only.');
      return;
    }
    if (!managingModule) return;
    const currentSubs = Array.isArray(managingModule.subSections) ? managingModule.subSections : [];
    const updatedSubs = currentSubs.filter((s) => s.id !== subId);
    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, subSections: updatedSubs } : m
    );
    setConfirmDeleteSubId(null);
    void syncModulesWithFeedback(updatedModules, 'Sub-section removed & synced.');
  };

  const handleMoveSubSection = (index: number, direction: 'up' | 'down') => {
    if (!managingModule) return;
    const currentSubs = Array.isArray(managingModule.subSections) ? [...managingModule.subSections] : [];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentSubs.length) return;

    const temp = currentSubs[index];
    currentSubs[index] = currentSubs[targetIndex];
    currentSubs[targetIndex] = temp;

    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, subSections: currentSubs } : m
    );
    void syncModulesWithFeedback(updatedModules, 'Sub-section order updated & synced.');
  };

  const startEditSubSection = (sub: SubSectionItem) => {
    setEditingSubSectionId(sub.id);
    setSubSectionForm({
      name: sub.name,
      desc: sub.desc,
      tag: sub.tag || 'SUB',
      tagBg: sub.tagBg || 'bg-[#5B63E6]',
      iconName: sub.iconName || managingModule?.iconName || 'Sparkles',
      iconBg: sub.iconBg || managingModule?.iconBg || 'bg-indigo-600 text-white',
      url: sub.url || '',
      imageUrl: sub.imageUrl || '',
      normalUserVisible: Boolean(sub.normalUserVisible),
    });
    setIsAddingSubSection(true);
  };

  // Publish Live to Cloud Firestore
  const handlePublishToPublic = async () => {
    setIsPublishing(true);
    const safeOwner = sanitizeOwnerConfigForPublicSync(ownerConfig);
    try {
      const firestoreSynced = await saveGlobalConfigToFirestore(safeOwner, modules, Date.now());
      if (firestoreSynced) {
        setPublishSuccess(true);
        showToast('Published live to Cloud Firestore for all users!');
        setTimeout(() => setPublishSuccess(false), 3000);
      } else {
        showToast(getLastGlobalConfigWriteError() || 'Could not sync changes to Cloud Firestore.');
      }
    } catch {
      showToast(getLastGlobalConfigWriteError() || 'Failed to sync changes to Cloud Firestore.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCopyConfig = () => {
    const safeOwner = sanitizeOwnerConfigForPublicSync(ownerConfig);
    const dataTsContent = `import { AppModule, OwnerConfig, UserConfig } from './types';

export const INITIAL_MODULES: AppModule[] = ${JSON.stringify(modules, null, 2)};

export const DEFAULT_OWNER: OwnerConfig = ${JSON.stringify(safeOwner, null, 2)};

export const DEFAULT_USER: UserConfig = {
  name: '',
  avatarUrl: '',
  isFirstTime: true,
};
`;
    navigator.clipboard.writeText(dataTsContent).then(() => {
      setCopySuccess(true);
      showToast('Source config copied to clipboard.');
      setTimeout(() => setCopySuccess(false), 3000);
    });
  };

  const handleExportBackup = () => {
    const backupData = {
      version: 3,
      exportedAt: new Date().toISOString(),
      ownerConfig: sanitizeOwnerConfigForPublicSync(ownerConfig),
      modules,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    void downloadBlobForAndroidAndWeb(blob, `Portal_Backup_${Date.now()}.json`);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.ownerConfig && Array.isArray(parsed.modules)) {
          const safeOwner = sanitizeOwnerConfigForPublicSync(parsed.ownerConfig);
          await onSaveOwnerConfig(safeOwner);
          await onSaveModules(parsed.modules);
          setOwnerName(safeOwner.name);
          setOwnerAvatarUrl(safeOwner.avatarUrl);
          setOwnerTitle(safeOwner.title);
          setOwnerBio(safeOwner.bio);
          setQuote(safeOwner.quote);
          setQuoteAuthor(safeOwner.quoteAuthor);
          setCustomOwnerId(safeOwner.ownerId || 'owner');
          setNewAdminPin('');

          const synced = await saveGlobalConfigToFirestore(safeOwner, parsed.modules, Date.now());
          showToast(
            synced
              ? 'Backup restored and synced live!'
              : getLastGlobalConfigWriteError() || 'Restored locally, but Cloud sync failed.'
          );
        } else {
          showToast('Invalid backup file format.');
        }
      } catch (err) {
        console.error(err);
        showToast('Failed to parse backup JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ============================================================================
  // 1. SIGN-IN SCREEN (ID + PASSWORD FOR OWNER & TEAM MEMBERS)
  // ============================================================================
  if (!session || !session.authenticated) {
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
        className={`min-h-[100dvh] flex items-center justify-center px-4 py-6 font-sans relative overflow-y-auto ${
          isDark ? 'bg-[#070B14] text-slate-100' : 'bg-[#F3F6FB] text-slate-900'
        }`}
      >
        <div
          className={`w-full max-w-md rounded-[1.75rem] border p-5 sm:p-8 shadow-2xl space-y-6 relative overflow-hidden ${
            isDark
              ? 'bg-[#0E1526]/95 border-white/10 shadow-black/60'
              : 'bg-white border-slate-200/90 shadow-slate-900/10'
          }`}
        >
          <div
            className="absolute top-0 inset-x-10 h-[1.5px] bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent pointer-events-none"
            aria-hidden="true"
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div
                className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl border ${
                  isDark
                    ? 'bg-indigo-500/15 text-indigo-300 border-indigo-400/25'
                    : 'bg-indigo-50 text-indigo-600 border-indigo-200'
                }`}
              >
                <Lock size={21} />
              </div>
              <button
                type="button"
                onClick={onClose}
                className={`min-h-[44px] text-xs font-semibold inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/15 text-slate-300 hover:text-white hover:bg-white/10'
                    : 'border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ArrowLeft size={14} /> Back to Portal
              </button>
            </div>

            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">Admin & Team Sign In</h1>
              <p className={`text-xs sm:text-[13px] leading-relaxed mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Sign in with your Login ID and password to manage portal modules, team accounts, or owner profile.
              </p>
            </div>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-id"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Login ID / Username
              </label>
              <input
                id="admin-login-id"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                placeholder={`Enter "${ownerConfig.ownerId || 'owner'}" or team ID`}
                value={loginId}
                onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                onChange={(e) => setLoginId(e.target.value)}
                disabled={loginLockSeconds > 0 || isLoggingIn}
                className={`w-full min-h-[48px] border rounded-xl px-4 py-3 text-base sm:text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                  isDark
                    ? 'bg-[#080C17] border-white/15 text-white placeholder:text-slate-500 focus:border-indigo-500'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-password"
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                4+ Digit Password
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  placeholder="Enter 4+ digit password"
                  value={loginPassword}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  disabled={loginLockSeconds > 0 || isLoggingIn}
                  className={`w-full min-h-[48px] border rounded-xl pl-4 pr-12 py-3 text-base sm:text-sm font-mono tracking-wider transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                    isDark
                      ? 'bg-[#080C17] border-white/15 text-white placeholder:text-slate-500 focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className={`absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {loginLockSeconds > 0 && (
              <div className="flex items-center gap-2 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-semibold">
                <ShieldAlert size={16} className="shrink-0" />
                <span>Brute-force lock active. Retry in {loginLockSeconds}s.</span>
              </div>
            )}

            {loginError && (
              <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-semibold">
                <AlertCircle size={16} className="shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLockSeconds > 0 || isLoggingIn}
              className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Unlock size={17} /> {isLoggingIn ? 'Verifying...' : 'Sign In to Workspace'}
            </button>
          </form>

          <div
            className={`pt-4 border-t grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs ${
              isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-600'
            }`}
          >
            <div>
              <span className={`font-semibold block ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Owner Access
              </span>
              <span>Full Portal, Team &amp; Profile Control</span>
            </div>
            <div>
              <span className={`font-semibold block ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Team Access
              </span>
              <span>Home Modules &amp; Sub-Sections</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 2. SIMPLIFIED ADMIN WORKSPACE (ROLE-BASED: OWNER VS TEAM EDITOR)
  // ============================================================================
  return (
    <div
      className={`min-h-screen font-sans ${
        isDark ? 'bg-[#090D16] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Top Bar Contract: 3 Clean Zones with Status-Bar Safe-Area Padding */}
      <header
        style={{ paddingTop: topSafePadding }}
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark ? 'bg-[#090D16]/90 border-slate-800' : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-3 pt-1 flex items-center justify-between gap-4">
          {/* Zone 1: Back + Title + Role Context */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onClose}
              className={`p-2 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="Back to App"
            >
              <ArrowLeft size={17} />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Admin Workspace
              </h1>
              <div
                className={`flex items-center gap-1.5 text-xs truncate ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span>
                  {currentRole === 'owner' ? 'Owner Full Access' : `Team Editor (${session.displayName})`}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentRole === 'owner' ? `@${session.userId}` : 'Home Page Only'}
                </span>
              </div>
            </div>
          </div>

          {/* Zone 2: Primary Action + Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePublishToPublic}
              disabled={isPublishing}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                publishSuccess
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {isPublishing ? (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : publishSuccess ? (
                <Check size={14} />
              ) : (
                <Upload size={14} />
              )}
              <span>{isPublishing ? 'Syncing...' : publishSuccess ? 'Synced Live' : 'Publish Changes'}</span>
            </button>

            <button
              onClick={handleLogout}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-300 hover:text-rose-400 hover:border-rose-500/30'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-rose-600'
              }`}
              title="Sign Out"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Bar: Owner sees all 4 tabs; Team Member sees Home Page Only banner */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-3">
          {currentRole === 'owner' ? (
            <div
              className={`inline-flex items-center gap-1 p-1 rounded-xl border overflow-x-auto max-w-full no-scrollbar ${
                isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                onClick={() => setActiveSubTab('modules')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === 'modules'
                    ? 'bg-indigo-600 text-white'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layout size={14} />
                <span>Home Page ({modules.length})</span>
              </button>

              <button
                onClick={() => setActiveSubTab('users')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === 'users'
                    ? 'bg-indigo-600 text-white'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck size={14} />
                <span>
                  Users &amp; Roles{registeredUsers.length > 0 ? ` (${registeredUsers.length})` : ''}
                </span>
              </button>

              <button
                onClick={() => setActiveSubTab('chats')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === 'chats'
                    ? 'bg-indigo-600 text-white'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageCircle size={14} />
                <span>
                  Chats
                  {totalAdminUnreadCount > 0 ? ` (${totalAdminUnreadCount})` : ''}
                </span>
              </button>

              <button
                onClick={() => setActiveSubTab('team')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === 'team'
                    ? 'bg-indigo-600 text-white'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users size={14} />
                <span>Team Access ({teamMembers.length})</span>
              </button>

              <button
                onClick={() => setActiveSubTab('owner')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === 'owner'
                    ? 'bg-indigo-600 text-white'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Crown size={14} />
                <span>Owner Profile</span>
              </button>

              <button
                onClick={() => setActiveSubTab('settings')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === 'settings'
                    ? 'bg-indigo-600 text-white'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Shield size={14} />
                <span>Security & Backup</span>
              </button>
            </div>
          ) : (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-300'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <span className="font-medium">
                Signed in as <strong>{session.displayName}</strong> (@{session.userId})
              </span>
              <span className={isDark ? 'text-indigo-400 font-semibold' : 'text-indigo-600 font-semibold'}>
                Admin · Create &amp; Edit Modules Only
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Container with Navigation-Bar Safe-Area Bottom Clearance */}
      <main
        className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6"
        style={{ paddingBottom: `calc(${bottomSafeOffset} + 56px)` }}
      >
        {/* Toast Banner */}
        {statusBanner && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              isDark
                ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
                : 'bg-indigo-50 border-indigo-200 text-indigo-700'
            }`}
          >
            <span className="flex items-center gap-2">
              <Check size={14} /> {statusBanner}
            </span>
            <button onClick={() => setStatusBanner(null)} className="opacity-70 hover:opacity-100">
              <X size={14} />
            </button>
          </div>
        )}

        {/* ===================================================================
            TAB 1: HOME PAGE MODULES & SUB-SECTIONS (OWNER + TEAM EDITORS)
           =================================================================== */}
        {effectiveTab === 'modules' && (
          <div className="space-y-5">
            {currentRole !== 'owner' && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-2.5 text-xs ${
                  isDark
                    ? 'bg-indigo-500/[0.08] border-indigo-500/25 text-indigo-200'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                }`}
              >
                <Shield size={15} className="text-indigo-400 shrink-0" />
                <span>
                  <strong>Admin Permissions:</strong> You can create, edit, duplicate, and reorder modules &amp; sub-sections. Deleting modules is restricted to the Owner.
                </span>
              </div>
            )}
            {/* Toolbar: Search + Stats + Add Module Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">Home Page Modules</h2>
                <p className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {modules.length} Modules · {normalVisibleModuleCount} Normal-Visible · {totalSubSections} Sub-Sections
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 sm:w-60">
                  <Search
                    size={14}
                    className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}
                  />
                  <input
                    type="text"
                    placeholder="Filter modules..."
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    className={`w-full border rounded-xl pl-8 pr-8 py-2 text-xs transition-colors focus:outline-none ${
                      isDark
                        ? 'bg-[#0F172A] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                        : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                    }`}
                  />
                  {moduleSearch && (
                    <button
                      type="button"
                      onClick={() => setModuleSearch('')}
                      aria-label="Clear filter"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => {
                    setEditingModuleId(null);
                    setModuleForm({
                      name: '',
                      desc: '',
                      tag: 'NEW',
                      tagBg: 'bg-[#5B63E6]',
                      iconName: 'Sparkles',
                      iconBg: 'bg-[#1A1D27] text-white',
                      url: '',
                      imageUrl: '',
                      normalUserVisible: false,
                    });
                    setIsAddingModule(true);
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus size={15} /> Add Module
                </button>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  ['all', 'All Modules'],
                  ['normal', `Normal-Visible (${normalVisibleModuleCount})`],
                  ['sub', 'With Sub-Sections'],
                  ['direct', 'Direct Links'],
                  ['chat', 'Direct Chat'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModuleFilter(key)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    moduleFilter === key
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : isDark
                      ? 'bg-[#0F172A] border-slate-800 text-slate-400 hover:text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Clean Modules List */}
            {filteredModules.length === 0 ? (
              <div
                className={`p-10 rounded-2xl border text-center space-y-3 ${
                  isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <p className="text-sm font-semibold">No modules match your filters</p>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Try clearing the search query or switching filters.
                </p>
                {(moduleSearch || moduleFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setModuleSearch('');
                      setModuleFilter('all');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredModules.map((mod) => {
                  const realIndex = modules.findIndex((m) => m.id === mod.id);
                  const subCount = Array.isArray(mod.subSections) ? mod.subSections.length : 0;
                  const ModIcon = getAdminIconComponent(mod.iconName);
                  return (
                    <div
                      key={mod.id}
                      className={`p-4 rounded-2xl border transition-colors flex flex-col justify-between gap-3.5 ${
                        isDark
                          ? 'bg-[#0F172A] border-slate-800 hover:border-slate-700'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Up/Down Order Controls */}
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveModule(realIndex, 'up')}
                              disabled={realIndex <= 0}
                              title="Move Up"
                              className={`p-1 rounded border disabled:opacity-25 cursor-pointer ${
                                isDark
                                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveModule(realIndex, 'down')}
                              disabled={realIndex === -1 || realIndex >= modules.length - 1}
                              title="Move Down"
                              className={`p-1 rounded border disabled:opacity-25 cursor-pointer ${
                                isDark
                                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowDown size={11} />
                            </button>
                          </div>

                          {/* Module Thumbnail */}
                          <div
                            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 overflow-hidden border ${
                              mod.imageUrl
                                ? isDark
                                  ? 'bg-slate-900 border-slate-800'
                                  : 'bg-slate-100 border-slate-200'
                                : `${mod.iconBg || 'bg-indigo-600 text-white'} border-white/15`
                            }`}
                          >
                            {mod.imageUrl ? (
                              <ImageWithFallback
                                src={mod.imageUrl}
                                className="w-12 h-12 rounded-xl object-cover"
                              />
                            ) : (
                              <ModIcon size={20} />
                            )}
                          </div>

                          {/* Module Details */}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs">
                              <h3 className="font-bold text-sm truncate">
                                {mod.name.replace(/\n/g, ' ')}
                              </h3>
                              <span className={isDark ? 'text-slate-600' : 'text-slate-300'}>·</span>
                              <span
                                className={`text-[11px] font-semibold shrink-0 ${
                                  isDark ? 'text-indigo-400' : 'text-indigo-600'
                                }`}
                              >
                                {mod.tag}
                              </span>
                            </div>
                            <p
                              className={`text-xs truncate mt-0.5 ${
                                isDark ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              {mod.desc}
                            </p>
                            <div
                              className={`text-[11px] truncate mt-1 flex items-center gap-1 tabular-nums ${
                                subCount > 0
                                  ? isDark
                                    ? 'text-indigo-300 font-medium'
                                    : 'text-indigo-600 font-medium'
                                  : mod.url
                                  ? isDark
                                    ? 'text-slate-400'
                                    : 'text-slate-500'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {subCount > 0 ? (
                                <>
                                  <Layers size={11} />
                                  <span>
                                    {subCount} Sub-Section{subCount > 1 ? 's' : ''} (Links inside Sub-Sections)
                                  </span>
                                </>
                              ) : mod.url ? (
                                <>
                                  <Globe size={11} />
                                  <span className="truncate">{mod.url}</span>
                                </>
                              ) : (
                                <span>Direct Chat (User ↔ Admin)</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Clean Action Bar */}
                      <div
                        className={`flex items-center justify-between gap-2 pt-2.5 border-t flex-wrap ${
                          isDark ? 'border-slate-800/80' : 'border-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setManagingSubSectionsModuleId(mod.id);
                              setIsAddingSubSection(false);
                              setEditingSubSectionId(null);
                              setConfirmDeleteSubId(null);
                            }}
                            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border-indigo-500/25'
                                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                            }`}
                          >
                            <Layers size={13} />
                            <span className="tabular-nums">Sub-Sections ({subCount})</span>
                          </button>

                          {!(
                            mod.id === 1 ||
                            mod.iconName === 'MessageCircle' ||
                            mod.name.toLowerCase().includes('direct chat')
                          ) && (
                            <button
                              type="button"
                              onClick={() => handleToggleModuleNormalVisibility(mod)}
                              title={
                                mod.normalUserVisible
                                  ? 'Visible to Normal Users + VIP/Admins (tap to restrict to VIP Only)'
                                  : 'VIP & Admins Only (tap to unlock for Normal Users)'
                              }
                              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                mod.normalUserVisible
                                  ? isDark
                                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                  : isDark
                                  ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/25'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200'
                              }`}
                            >
                              {mod.normalUserVisible ? <Eye size={12} /> : <Star size={12} />}
                              <span>{mod.normalUserVisible ? 'Normal + VIP' : 'VIP Only'}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDuplicateModule(mod)}
                            title="Duplicate Module"
                            className={`p-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditModule(mod)}
                            className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                              isDark
                                ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-800'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            <Edit2 size={12} /> Edit
                          </button>

                          {currentRole === 'owner' && (
                            confirmDeleteModuleId === mod.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteModule(mod.id)}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteModuleId(null)}
                                  className="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteModuleId(mod.id)}
                                className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-colors cursor-pointer"
                                title="Delete Module (Owner Only)"
                              >
                                <Trash2 size={14} />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 1A: REGISTERED USERS & 4-TIER ROLE MANAGEMENT (OWNER ONLY)
           =================================================================== */}
        {effectiveTab === 'users' && currentRole === 'owner' && (
          <div className="space-y-5">
            {/* Header & Sync Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                  <ShieldCheck size={17} className="text-indigo-400" />
                  <span>Registered Users &amp; Roles</span>
                </h2>
                <p className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {userRoleCounts.all} Total · {userRoleCounts.user} Normal · {userRoleCounts.vip} VIP · {userRoleCounts.admin} Admins · {userRoleCounts.banned} Banned
                  {usersLastSyncedAt
                    ? ` · Synced ${new Date(usersLastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                    : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search
                    size={14}
                    className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}
                  />
                  <input
                    type="text"
                    placeholder="Search @username, name, email..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className={`w-full border rounded-xl pl-8 pr-8 py-2 text-xs transition-colors focus:outline-none ${
                      isDark
                        ? 'bg-[#0F172A] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                        : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                    }`}
                  />
                  {userSearch && (
                    <button
                      type="button"
                      onClick={() => setUserSearch('')}
                      aria-label="Clear user search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleRefreshRegisteredUsers}
                  disabled={isLoadingUsers}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    isDark
                      ? 'bg-[#0F172A] border-slate-800 text-slate-200 hover:border-slate-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw size={13} className={isLoadingUsers ? 'animate-spin' : ''} />
                  <span>{isLoadingUsers ? 'Syncing...' : 'Refresh'}</span>
                </button>

                {onOpenUserAdmin && (
                  <button
                    type="button"
                    onClick={onOpenUserAdmin}
                    className="min-h-[38px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Users size={13} />
                    <span>Open /user</span>
                  </button>
                )}
              </div>
            </div>

            {usersLoadError && (
              <div
                role="alert"
                className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  isDark
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <span className="flex items-center gap-2">
                  <ShieldAlert size={14} /> {usersLoadError}
                </span>
                <button
                  type="button"
                  onClick={handleRefreshRegisteredUsers}
                  className="font-semibold underline cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Compact Firebase Capacity & Role Guide Banner */}
            <div
              className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-300'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <HardDrive size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Firebase Live Sync: </span>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                    Promote roles, set timed or permanent ban limits, or permanently remove accounts in real time.
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-indigo-400 shrink-0">
                VIP = All Modules · Normal = Selected Only
              </span>
            </div>

            {/* Role Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  ['all', `All (${userRoleCounts.all})`],
                  ['user', `Normal (${userRoleCounts.user})`],
                  ['vip', `VIP (${userRoleCounts.vip})`],
                  ['admin', `Admins (${userRoleCounts.admin})`],
                  ['banned', `Banned (${userRoleCounts.banned})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setUserRoleFilter(key)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    userRoleFilter === key
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : isDark
                      ? 'bg-[#0F172A] border-slate-800 text-slate-400 hover:text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Users List */}
            {isLoadingUsers && visibleRegisteredUsers.length === 0 ? (
              <div
                className={`p-10 rounded-2xl border text-center space-y-2 ${
                  isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="w-7 h-7 mx-auto rounded-full border-2 border-indigo-400/30 border-t-indigo-500 animate-spin" />
                <p className="text-xs font-semibold text-slate-400">Loading registered accounts...</p>
              </div>
            ) : filteredRegisteredUsers.length === 0 ? (
              <div
                className={`p-10 rounded-2xl border text-center space-y-2 ${
                  isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <p className="text-sm font-semibold">
                  {visibleRegisteredUsers.length === 0
                    ? 'No Registered Users Yet'
                    : 'No users match your search or filter'}
                </p>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {visibleRegisteredUsers.length === 0
                    ? 'When users sign up with a unique @username and email, they appear here automatically as Normal Users ready for VIP or Admin upgrades.'
                    : 'Try clearing your search query or switching the role filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRegisteredUsers.map((u) => {
                  const effRole = getEffectiveUserRole(u);
                  const restriction = getUserRestrictionInfo(u);
                  const isBusy = updatingUserUid === u.uid;
                  const isBanOpen = banEditorUserUid === u.uid;
                  const isConfirmRemove = confirmRemoveUserUid === u.uid;

                  return (
                    <div
                      key={u.uid}
                      className={`p-4 rounded-2xl border space-y-3 transition-colors ${
                        restriction.isBanned
                          ? isDark
                            ? 'bg-rose-950/20 border-rose-500/30'
                            : 'bg-rose-50/70 border-rose-200'
                          : isDark
                          ? 'bg-[#0F172A] border-slate-800 hover:border-slate-700'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <ImageWithFallback
                            src={u.avatarUrl}
                            alt={u.displayName}
                            fallbackText={u.displayName}
                            className="w-11 h-11 rounded-xl object-cover border border-indigo-500/35 shrink-0"
                            containerClassName="w-11 h-11 rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm truncate">{u.displayName}</span>
                              <span
                                className={`text-xs font-semibold ${
                                  effRole === 'admin'
                                    ? isDark
                                      ? 'text-cyan-300'
                                      : 'text-cyan-700'
                                    : effRole === 'vip'
                                    ? isDark
                                      ? 'text-amber-300'
                                      : 'text-amber-700'
                                    : isDark
                                    ? 'text-slate-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                · {effRole === 'vip' ? 'VIP User' : effRole === 'admin' ? 'Admin' : 'Normal'}
                              </span>
                              {restriction.isBanned && (
                                <span className="text-xs font-semibold text-rose-500 inline-flex items-center gap-1 tabular-nums">
                                  <span>·</span>
                                  <Clock size={11} />
                                  <span>
                                    Banned (
                                    {restriction.isPermanent
                                      ? 'Permanent'
                                      : formatBanTimeRemaining(restriction.banUntil, usersNowTick)}
                                    )
                                  </span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap mt-0.5 text-xs">
                              <span className={`font-mono font-semibold ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
                                @{u.username}
                              </span>
                              <span className="opacity-40">·</span>
                              <span className={`truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                {u.email}
                              </span>
                            </div>
                            {restriction.isBanned && restriction.banReason && (
                              <p className={`mt-1 text-[11px] ${isDark ? 'text-rose-300/90' : 'text-rose-600'}`}>
                                Ban note: {restriction.banReason}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Role Upgrade Controls + Timed Ban Limit + Remove */}
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <div
                            className={`inline-flex items-center p-1 rounded-xl border ${
                              isDark ? 'bg-[#090D16] border-slate-800' : 'bg-slate-100 border-slate-200'
                            }`}
                          >
                            {(
                              [
                                ['user', 'Normal'],
                                ['vip', 'VIP'],
                                ['admin', 'Admin'],
                              ] as const
                            ).map(([roleKey, roleLabel]) => {
                              const active = effRole === roleKey;
                              return (
                                <button
                                  key={roleKey}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    if (!active) void handleChangeUserRole(u, roleKey);
                                  }}
                                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                    active
                                      ? roleKey === 'admin'
                                        ? 'bg-cyan-600 text-white'
                                        : roleKey === 'vip'
                                        ? 'bg-amber-500 text-slate-950'
                                        : 'bg-indigo-600 text-white'
                                      : isDark
                                      ? 'text-slate-400 hover:text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {roleLabel}
                                </button>
                              );
                            })}
                          </div>

                          {restriction.isBanned ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleUnbanUser(u)}
                                className="min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
                              >
                                <UserCheck size={13} />
                                <span>Unban</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setBanEditorUserUid(isBanOpen ? null : u.uid);
                                  setConfirmRemoveUserUid(null);
                                  setBanReasonInput(restriction.banReason || '');
                                }}
                                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                  isBanOpen
                                    ? 'bg-amber-500 border-amber-500 text-slate-950'
                                    : isDark
                                    ? 'border-slate-700 text-slate-300 hover:border-amber-500/50'
                                    : 'border-slate-200 text-slate-700 hover:border-amber-400'
                                }`}
                              >
                                <Clock size={13} />
                                <span>Limit</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBanEditorUserUid(isBanOpen ? null : u.uid);
                                setConfirmRemoveUserUid(null);
                                setBanReasonInput('');
                              }}
                              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                isBanOpen
                                  ? 'bg-amber-500 border-amber-500 text-slate-950'
                                  : isDark
                                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-300 hover:bg-amber-500/20'
                                  : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                              }`}
                            >
                              <Ban size={13} />
                              <span>Ban Limit</span>
                            </button>
                          )}

                          {isConfirmRemove ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleConfirmRemoveRegisteredUser(u)}
                                className="min-h-[36px] px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmRemoveUserUid(null)}
                                className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                                  isDark
                                    ? 'border-slate-700 text-slate-300'
                                    : 'border-slate-200 text-slate-600'
                                }`}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setConfirmRemoveUserUid(u.uid);
                                setBanEditorUserUid(null);
                              }}
                              title="Permanently remove user & release @username"
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border bg-rose-500/10 border-rose-500/25 text-rose-400 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Timed Ban Composer */}
                      {isBanOpen && (
                        <div
                          className={`pt-3 border-t space-y-2.5 ${
                            isDark ? 'border-slate-800' : 'border-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {(
                              [
                                ['1h', '1 Hour'],
                                ['6h', '6 Hours'],
                                ['24h', '24 Hours'],
                                ['3d', '3 Days'],
                                ['7d', '7 Days'],
                                ['30d', '30 Days'],
                                ['permanent', 'Permanent'],
                                ['custom', 'Custom Hours'],
                              ] as const
                            ).map(([presetKey, presetLabel]) => (
                              <button
                                key={presetKey}
                                type="button"
                                onClick={() => setBanDurationPreset(presetKey)}
                                className={`min-h-[30px] px-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                  banDurationPreset === presetKey
                                    ? presetKey === 'permanent'
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : 'bg-amber-500 border-amber-500 text-slate-950'
                                    : isDark
                                    ? 'bg-[#090D16] border-slate-800 text-slate-300'
                                    : 'bg-slate-50 border-slate-200 text-slate-700'
                                }`}
                              >
                                {presetLabel}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            {banDurationPreset === 'custom' && (
                              <input
                                type="number"
                                min={1}
                                max={8760}
                                value={banCustomHours}
                                onChange={(e) => setBanCustomHours(e.target.value)}
                                placeholder="Hours"
                                className={`w-28 min-h-[36px] rounded-xl border px-3 text-xs font-mono focus:outline-none ${
                                  isDark
                                    ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                                    : 'bg-white border-slate-200 text-slate-900 focus:border-indigo-600'
                                }`}
                              />
                            )}
                            <input
                              type="text"
                              maxLength={160}
                              value={banReasonInput}
                              onChange={(e) => setBanReasonInput(e.target.value)}
                              placeholder="Optional ban reason shown to user..."
                              className={`flex-1 min-h-[36px] rounded-xl border px-3 text-xs focus:outline-none ${
                                isDark
                                  ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                              }`}
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApplyUserBan(u)}
                              className="min-h-[36px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Apply Ban
                            </button>
                            <button
                              type="button"
                              onClick={() => setBanEditorUserUid(null)}
                              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                                isDark
                                  ? 'border-slate-700 text-slate-300'
                                  : 'border-slate-200 text-slate-600'
                              }`}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 1B: LOCKED 1-ON-1 DIRECT CHAT MANAGER (OWNER ONLY)
           =================================================================== */}
        {effectiveTab === 'chats' && currentRole === 'owner' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">
                  Private 1-on-1 Firebase Chat
                </h2>
                <p className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Owner ↔ Verified Listed Admins only · Photos &amp; Images only.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAdminRefreshChats}
                disabled={isSyncingChats}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto ${
                  isDark
                    ? 'bg-[#0F172A] border-slate-800 text-slate-200 hover:border-slate-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <RotateCcw size={13} className={isSyncingChats ? 'animate-spin' : ''} />
                <span>{isSyncingChats ? 'Syncing...' : 'Sync Firebase'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column: Active Listed Admin Chat Rooms */}
              <div className="lg:col-span-5 space-y-2.5">
                {mergedAdminChatUsers.length === 0 && (
                  <div
                    className={`p-5 rounded-2xl border text-center space-y-1.5 ${
                      isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                    }`}
                  >
                    <p className="text-sm font-bold">No Listed Admins Yet</p>
                    <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Add an admin in the Team tab so they can verify once and chat 1-on-1 with you.
                    </p>
                  </div>
                )}
                {mergedAdminChatUsers.map((u) => {
                  const isSelected = activeAdminChatId === u.userId;
                  const isConfirming = confirmDeleteAdminChatId === u.userId;
                  const unreadCount = u.unreadByAdmin || 0;

                  return (
                    <div
                      key={u.userId}
                      className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
                        isSelected
                          ? isDark
                            ? 'bg-indigo-500/10 border-indigo-500/40'
                            : 'bg-indigo-50/70 border-indigo-300'
                          : isDark
                          ? 'bg-[#0F172A] border-slate-800'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveAdminChatId(u.userId)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative shrink-0">
                            <ImageWithFallback
                              src={u.avatarUrl}
                              alt={u.name}
                              fallbackText={u.name}
                              className="w-11 h-11 rounded-full object-cover border border-indigo-500/35"
                              containerClassName="w-11 h-11 rounded-full"
                            />
                            {u.isOnline && (
                              <span
                                title="Online"
                                className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0F172A]"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm truncate">{u.name}</span>
                              {isTeamAdminChatId(u.userId) && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 shrink-0">
                                  ADMIN
                                </span>
                              )}
                              {u.pinnedByAdmin && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-400">
                                  <Pin size={10} /> Pinned
                                </span>
                              )}
                              {unreadCount > 0 && (
                                <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                                  {unreadCount}
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-[11px] font-mono truncate ${
                                isDark ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              @{u.userId} {u.isOnline ? '· Online' : ''}
                            </p>
                            <p
                              className={`text-xs mt-1 truncate ${
                                isDark ? 'text-slate-300' : 'text-slate-700'
                              }`}
                            >
                              {u.lastMessageText || 'No messages yet'}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAdminTogglePinChat(u)}
                            disabled={adminPinBusyId === u.userId}
                            title={u.pinnedByAdmin ? 'Unpin chat' : 'Pin chat'}
                            aria-label={u.pinnedByAdmin ? 'Unpin chat' : 'Pin chat'}
                            className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                              u.pinnedByAdmin
                                ? 'bg-amber-500/15 border-amber-400/35 text-amber-400'
                                : isDark
                                ? 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {u.pinnedByAdmin ? <PinOff size={13} /> : <Pin size={13} />}
                            <span className="hidden sm:inline">
                              {u.pinnedByAdmin ? 'Unpin' : 'Pin'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteAdminChatId(isConfirming ? null : u.userId)
                            }
                            title="Delete chat messages only"
                            aria-label="Delete chat messages only"
                            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                              isConfirming
                                ? 'bg-rose-600 border-rose-500 text-white'
                                : isDark
                                ? 'bg-rose-500/10 border-rose-500/20 text-rose-300 hover:bg-rose-500/20'
                                : 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                            }`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {isConfirming && (
                        <div
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                            isDark
                              ? 'bg-rose-950/60 border-rose-500/30 text-rose-200'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          <span className="font-semibold truncate">
                            Delete messages with {u.name}? (Chat stays)
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isDeletingAdminChat}
                              onClick={() => handleAdminDeleteChat(u.userId)}
                              className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                            >
                              {isDeletingAdminChat ? 'Deleting...' : 'Delete Messages'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAdminChatId(null)}
                              className={`min-h-[34px] px-2.5 rounded-lg font-semibold cursor-pointer ${
                                isDark
                                  ? 'bg-slate-800 text-slate-200'
                                  : 'bg-white border border-slate-200 text-slate-700'
                              }`}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Right Column: Live Thread Inspector & Quick Reply */}
              {activeAdminChatUser && (
                <div
                  className={`lg:col-span-7 p-4 rounded-2xl border flex flex-col space-y-3 ${
                    isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b pb-3 border-slate-800/60">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold truncate">
                          {activeAdminChatUser.name}
                        </h3>
                        {activeAdminChatUser.pinnedByAdmin && (
                          <span className="text-[10px] font-bold text-amber-400 inline-flex items-center gap-0.5">
                            <Pin size={10} /> Pinned
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        @{activeAdminChatUser.userId}
                      </p>
                    </div>
                  </div>

                  <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                    {adminThreadMessages.length === 0 ? (
                      <p className={`text-xs text-center py-8 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        No messages in this thread yet. Send a message below to start chatting.
                      </p>
                    ) : (
                      adminThreadMessages.map((msg) => {
                        const isOwnerMsg = msg.senderRole === 'admin';
                        const peerLastReadAt = activeAdminChatUser.userLastReadAt || 0;
                        const isSeen =
                          isOwnerMsg && peerLastReadAt > 0 && msg.createdAt <= peerLastReadAt;

                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isOwnerMsg ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                                isOwnerMsg
                                  ? 'bg-indigo-600 text-white'
                                  : isDark
                                  ? 'bg-[#090D16] border border-slate-800 text-slate-200'
                                  : 'bg-slate-100 text-slate-900'
                              }`}
                            >
                              {(msg.mediaId || msg.mediaUrl) && (
                                <ChatMediaAttachment
                                  msg={msg}
                                  chatId={activeAdminChatUser.userId}
                                  isMine={isOwnerMsg}
                                  isDark={isDark}
                                />
                              )}
                              {(!msg.mediaId && !msg.mediaUrl) ||
                              (msg.text &&
                                msg.text !== '📷 Photo' &&
                                !msg.text.startsWith('📎 ')) ? (
                                <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                              ) : null}
                            </div>
                            <div
                              className={`flex items-center gap-1 mt-0.5 px-1 text-[10px] tabular-nums ${
                                isDark ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              <span>
                                {new Date(msg.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {isOwnerMsg &&
                                (isSeen ? (
                                  <CheckCheck size={12} className="text-sky-400" />
                                ) : (
                                  <Check size={11} className="opacity-75" />
                                ))}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleAdminSendQuickReply} className="flex items-center gap-2 pt-2 border-t border-slate-800/60">
                    <input
                      type="text"
                      enterKeyHint="send"
                      maxLength={2000}
                      placeholder={`Reply to ${activeAdminChatUser.name}...`}
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      className={`flex-1 min-h-[42px] border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                        isDark
                          ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyText.trim()}
                      className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Send size={13} />
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 2: TEAM ACCESS MANAGER (OWNER ONLY)
           =================================================================== */}
        {effectiveTab === 'team' && currentRole === 'owner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Create Team Account Card */}
            <form
              onSubmit={handleAddTeamMember}
              className={`lg:col-span-5 p-5 rounded-2xl border space-y-4 ${
                isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div>
                <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                  <Users size={17} className="text-indigo-400" />
                  Create Team Editor ID
                </h2>
                <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Listed admins can sign in to edit Home Page modules and also verify once per device to open private 1-on-1 Firestore Direct Chat with the Owner.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    className={`text-xs font-semibold block mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Team Member Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Sharma"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                        : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                    }`}
                  />
                </div>

                <div>
                  <label
                    className={`text-xs font-semibold block mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Login ID (Username)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. rahul01"
                    value={newMemberUserId}
                    onChange={(e) =>
                      setNewMemberUserId(e.target.value.toLowerCase().replace(/\s+/g, ''))
                    }
                    className={`w-full border rounded-xl px-3.5 py-2 text-xs font-mono focus:outline-none ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                        : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      className={`text-xs font-semibold ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        let candidate = '4829';
                        for (let i = 0; i < 30; i++) {
                          const code = String(Math.floor(1000 + Math.random() * 9000));
                          if (validateStrongPassword(code).valid) {
                            candidate = code;
                            break;
                          }
                        }
                        setNewMemberPassword(candidate);
                      }}
                      className="text-[11px] font-semibold text-indigo-400 hover:underline cursor-pointer"
                    >
                      Generate 4-Digit Password
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Enter 4+ digit password"
                    value={newMemberPassword}
                    onChange={(e) => setNewMemberPassword(e.target.value)}
                    className={`w-full border rounded-xl px-3.5 py-2 text-xs font-mono focus:outline-none ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                        : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                    }`}
                  />
                </div>
              </div>

              {teamError && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium">
                  {teamError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus size={15} /> Create Team Account
              </button>
            </form>

            {/* Existing Team Members List */}
            <div
              className={`lg:col-span-7 p-5 rounded-2xl border space-y-4 ${
                isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold tracking-tight">
                    Team Accounts ({teamMembers.length})
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Reset passwords, copy login IDs, or pause/revoke access anytime.
                  </p>
                </div>
              </div>

              {lastCreatedCreds && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5 min-w-0">
                    <p className="font-bold text-emerald-300">
                      Credentials Ready (@{lastCreatedCreds.userId})
                    </p>
                    <p className="text-[11px] opacity-80 truncate font-mono">
                      Password: {lastCreatedCreds.password} (SHA-256 hashed)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyMemberCredentials(
                        lastCreatedCreds.userId,
                        lastCreatedCreds.password,
                        'last_created'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {copiedMemberId === 'last_created' ? 'Copied!' : 'Copy Login'}
                  </button>
                </div>
              )}

              {teamMembers.length === 0 ? (
                <div
                  className={`p-8 rounded-xl border border-dashed text-center space-y-1.5 ${
                    isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  <p className="text-xs font-semibold">No team accounts created yet</p>
                  <p className="text-[11px]">
                    Use the form on the left to create an ID and 4+ digit password for your team members.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {teamMembers.map((member) => {
                    const isResetting = resetPasswordMemberId === member.id;
                    return (
                      <div
                        key={member.id}
                        className={`p-3.5 rounded-xl border space-y-3 ${
                          isDark
                            ? 'bg-[#090D16] border-slate-800'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm truncate">{member.name}</span>
                              <span className={isDark ? 'text-slate-600' : 'text-slate-300'}>·</span>
                              <span
                                className={`text-xs font-mono ${
                                  isDark ? 'text-indigo-400' : 'text-indigo-600'
                                }`}
                              >
                                @{member.userId}
                              </span>
                              <span className={isDark ? 'text-slate-600' : 'text-slate-300'}>·</span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  member.active ? 'text-emerald-400' : 'text-amber-400'
                                }`}
                              >
                                {member.active ? 'Active' : 'Paused'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs">
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                <Shield size={11} /> SHA-256 Protected
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyMemberCredentials(member.userId, undefined, member.id)
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                copiedMemberId === member.id
                                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {copiedMemberId === member.id ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedMemberId === member.id ? 'Copied' : 'Copy ID'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isResetting) {
                                  setResetPasswordMemberId(null);
                                  setResetPasswordValue('');
                                  setResetPasswordError('');
                                } else {
                                  setResetPasswordMemberId(member.id);
                                  let candidate = '4829';
                                  for (let i = 0; i < 30; i++) {
                                    const code = String(Math.floor(1000 + Math.random() * 9000));
                                    if (validateStrongPassword(code).valid) {
                                      candidate = code;
                                      break;
                                    }
                                  }
                                  setResetPasswordValue(candidate);
                                  setResetPasswordError('');
                                }
                              }}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                isResetting
                                  ? 'bg-indigo-600 border-indigo-500 text-white'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                              title="Reset Password"
                            >
                              <Key size={12} />
                              <span>Reset Key</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleTeamMemberActive(member.id)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                member.active
                                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-300 hover:bg-amber-500/20'
                                  : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20'
                              }`}
                              title={member.active ? 'Pause Member Access' : 'Activate Member Access'}
                            >
                              {member.active ? <UserX size={12} /> : <UserCheck size={12} />}
                              <span>{member.active ? 'Pause' : 'Enable'}</span>
                            </button>

                            {confirmDeleteMemberId === member.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTeamMember(member.id, member.name)}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMemberId(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMemberId(member.id)}
                                className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 cursor-pointer"
                                title="Delete Member"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        {isResetting && (
                          <div
                            className={`pt-2.5 border-t flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${
                              isDark ? 'border-slate-800' : 'border-slate-200'
                            }`}
                          >
                            <input
                              type="text"
                              value={resetPasswordValue}
                              onChange={(e) => setResetPasswordValue(e.target.value)}
                              placeholder="New 4+ digit password"
                              className={`flex-1 border rounded-lg px-3 py-1.5 text-xs font-mono focus:outline-none ${
                                isDark
                                  ? 'bg-[#0F172A] border-slate-800 text-white focus:border-indigo-500'
                                  : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => handleResetTeamMemberPassword(member)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              Save Password
                            </button>
                            {resetPasswordError && (
                              <span className="text-[11px] text-rose-400 font-medium">
                                {resetPasswordError}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 3: OWNER PROFILE & WELCOME QUOTE (OWNER ONLY)
           =================================================================== */}
        {effectiveTab === 'owner' && currentRole === 'owner' && (
          <form
            onSubmit={handleSaveOwner}
            className={`p-6 rounded-2xl border space-y-5 ${
              isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                  <Crown size={17} className="text-amber-400" />
                  Owner Profile & Home Quote
                </h2>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Update your public creator card and welcome quote displayed to students.
                </p>
              </div>
              {savedSuccess && (
                <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                  <Check size={14} /> Saved
                </span>
              )}
            </div>

            <div
              className={`flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border ${
                isDark ? 'bg-[#090D16] border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-indigo-500 shrink-0">
                <ImageWithFallback
                  src={ownerAvatarUrl}
                  alt="Owner"
                  fallbackText={ownerName}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="space-y-1.5 text-center sm:text-left flex-1">
                <div className="font-bold text-sm">{ownerName}</div>
                <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {ownerTitle}
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => ownerAvatarFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
                  >
                    <Upload size={13} /> Change Avatar Photo
                  </button>
                  {ownerAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => setOwnerAvatarUrl('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-xs font-semibold cursor-pointer"
                    >
                      <X size={13} /> Remove Photo
                    </button>
                  )}
                </div>
                <input
                  ref={ownerAvatarFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleOwnerAvatarUpload}
                  className="sr-only"
                  aria-hidden="true"
                  tabIndex={-1}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold block mb-1">Owner Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1">Title & Badge</label>
                <input
                  type="text"
                  value={ownerTitle}
                  onChange={(e) => setOwnerTitle(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div className="md:col-span-2">
                <label className="text-xs font-semibold block mb-1">Bio / About</label>
                <textarea
                  rows={2}
                  value={ownerBio}
                  onChange={(e) => setOwnerBio(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold block">
                    Home Page Motivational Quote
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      Quick Fill:
                    </span>
                    {QUOTE_PRESETS.map((qp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setQuote(qp.quote);
                          setQuoteAuthor(qp.author);
                        }}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          isDark
                            ? 'bg-[#090D16] border-slate-800 text-indigo-300 hover:border-indigo-500/40'
                            : 'bg-slate-50 border-slate-200 text-indigo-600 hover:bg-indigo-50'
                        }`}
                      >
                        Preset {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div className="md:col-span-2">
                <label className="text-xs font-semibold block mb-1">Quote Author</label>
                <input
                  type="text"
                  value={quoteAuthor}
                  onChange={(e) => setQuoteAuthor(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
            >
              Save Owner Profile
            </button>
          </form>
        )}

        {/* ===================================================================
            TAB 4: SECURITY CREDENTIALS & BACKUP (OWNER ONLY)
           =================================================================== */}
        {effectiveTab === 'settings' && currentRole === 'owner' && (
          <div className="space-y-6">
            {/* Security & System Summary Card */}
            <div
              className={`p-5 rounded-2xl border grid grid-cols-2 sm:grid-cols-4 gap-4 ${
                isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div>
                <span className={`text-[11px] font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Auth Protection
                </span>
                <span className="text-sm font-bold text-emerald-400 inline-flex items-center gap-1 mt-0.5">
                  <CheckCircle2 size={14} /> SHA-256 + Firestore
                </span>
              </div>
              <div>
                <span className={`text-[11px] font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Home Modules
                </span>
                <span className="text-sm font-bold tabular-nums block mt-0.5">
                  {modules.length} ({totalSubSections} Sub-Sections)
                </span>
              </div>
              <div>
                <span className={`text-[11px] font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Team Accounts
                </span>
                <span className="text-sm font-bold tabular-nums block mt-0.5">
                  {activeTeamCount} Active / {teamMembers.length} Total
                </span>
              </div>
              <div>
                <span className={`text-[11px] font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Admin URL Route
                </span>
                <span className="text-sm font-bold font-mono text-indigo-400 block mt-0.5">
                  /admin Locked
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Owner Login Credentials */}
              <form
                onSubmit={handleSaveOwner}
                className={`p-6 rounded-2xl border space-y-4 ${
                  isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div>
                  <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                    <Key size={17} className="text-indigo-400" />
                    Owner Login Credentials
                  </h2>
                  <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Update your master Owner ID and Password used to sign in with full administrative privileges.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1">Owner Login ID</label>
                    <input
                      type="text"
                      required
                      value={customOwnerId}
                      onChange={(e) =>
                        setCustomOwnerId(e.target.value.toLowerCase().replace(/\s+/g, ''))
                      }
                      placeholder="owner"
                      className={`w-full border rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none ${
                        isDark
                          ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                          : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold block mb-1">
                      New 4+ Digit Master Password
                    </label>
                    <input
                      type="password"
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                      placeholder="Leave blank to keep current 4+ digit password"
                      className={`w-full border rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none ${
                        isDark
                          ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                          : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                      }`}
                    />
                  </div>
                </div>

                {ownerCredentialError && (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{ownerCredentialError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
                >
                  Update Owner Credentials
                </button>
              </form>

              {/* Backup, Restore & Reset */}
              <div
                className={`p-6 rounded-2xl border space-y-4 ${
                  isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div>
                  <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                    <Database size={17} className="text-cyan-400" />
                    Cloud Backup & Restore
                  </h2>
                  <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Export a JSON snapshot of all modules, sub-sections, and team accounts, or restore from a file.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 hover:border-slate-700 text-slate-200'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <Download size={14} className="text-indigo-400" />
                    <span>Export Backup (.json)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 hover:border-slate-700 text-slate-200'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <FileUp size={14} className="text-emerald-400" />
                    <span>Restore Backup (.json)</span>
                  </button>
                  <input
                    ref={importFileRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t border-slate-800/60">
                  <button
                    type="button"
                    onClick={handleCopyConfig}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isDark
                        ? 'bg-[#090D16] border-slate-800 text-slate-300 hover:text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {copySuccess ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copySuccess ? 'Copied Source' : 'Copy data.ts Config'}</span>
                  </button>

                  {confirmResetAll ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmResetAll(false);
                          onResetDefaults();
                          showToast('Portal reset to defaults!');
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Full Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(false)}
                        className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(true)}
                      className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw size={13} /> Reset to Defaults
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* =====================================================================
          MODAL 1: CREATE / EDIT MODULE MODAL
         ===================================================================== */}
      {isAddingModule && (
        <div
          style={{ paddingTop: topSafePadding, paddingBottom: bottomSafeOffset }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center px-4 overflow-y-auto"
        >
          <form
            onSubmit={handleAddOrUpdateModule}
            className={`w-full max-w-lg rounded-2xl border p-6 space-y-4 shadow-2xl my-auto max-h-[90dvh] overflow-y-auto ${
              isDark ? 'bg-[#0F172A] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between border-b pb-3 border-slate-800/60">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Sparkles size={16} className="text-indigo-400" />
                <span>{editingModuleId !== null ? 'Edit Module' : 'Add Home Page Module'}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddingModule(false);
                  setEditingModuleId(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <span className="text-[11px] font-semibold text-slate-400 shrink-0">Presets:</span>
              {MODULE_PRESETS.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() =>
                    setModuleForm((prev) => ({
                      ...prev,
                      name: p.name,
                      desc: p.desc,
                      tag: p.tag,
                      tagBg: p.tagBg,
                      iconName: p.name.includes('Chat')
                        ? 'MessageCircle'
                        : p.name.includes('YouTube')
                        ? 'Video'
                        : p.name.includes('Drive')
                        ? 'Book'
                        : p.name.includes('Telegram')
                        ? 'Globe'
                        : 'GraduationCap',
                      url: p.url,
                      imageUrl: p.imageUrl,
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border cursor-pointer ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-indigo-300 hover:border-indigo-500/40'
                      : 'bg-slate-50 border-slate-200 text-indigo-600 hover:bg-indigo-50'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold block mb-1">Module Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Physics Wallah"
                  value={moduleForm.name}
                  onChange={(e) => setModuleForm({ ...moduleForm, name: e.target.value })}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1">Label Tag</label>
                <input
                  type="text"
                  placeholder="e.g. POPULAR, NEW"
                  value={moduleForm.tag}
                  onChange={(e) => setModuleForm({ ...moduleForm, tag: e.target.value })}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold block mb-1.5">Tag Color</label>
                <div className="flex flex-wrap items-center gap-2">
                  {TAG_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setModuleForm({ ...moduleForm, tagBg: c.value })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white transition-all cursor-pointer ${
                        c.value
                      } ${
                        moduleForm.tagBg === c.value
                          ? 'ring-2 ring-white scale-105'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold block mb-1.5">
                  Card Icon & Background (used when no photo is set)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {ICON_CHOICES.map(({ name, label, Icon }) => (
                    <button
                      key={name}
                      type="button"
                      title={label}
                      onClick={() => setModuleForm({ ...moduleForm, iconName: name })}
                      className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                        moduleForm.iconName === name
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : isDark
                          ? 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon size={15} />
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ICON_BG_OPTIONS.map((bg) => (
                    <button
                      key={bg.value}
                      type="button"
                      onClick={() => setModuleForm({ ...moduleForm, iconBg: bg.value })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        bg.value
                      } ${
                        moduleForm.iconBg === bg.value
                          ? 'ring-2 ring-indigo-400'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold block mb-1">Description</label>
                <input
                  type="text"
                  placeholder="Short description shown on the card"
                  value={moduleForm.desc}
                  onChange={(e) => setModuleForm({ ...moduleForm, desc: e.target.value })}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>

              <div className="sm:col-span-2">
                {editingModuleId !== null &&
                (modules.find((m) => m.id === editingModuleId)?.subSections || []).length > 0 ? (
                  <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center gap-2.5">
                    <Layers size={15} className="text-indigo-400 shrink-0" />
                    <p className="text-xs font-medium text-indigo-300">
                      Main module link is disabled because this module has Sub-Sections. Links are managed inside each Sub-Section.
                    </p>
                  </div>
                ) : (
                  <>
                    <label className="text-xs font-semibold block mb-1">
                      Target URL (Leave blank for Direct Chat or if adding Sub-Sections)
                    </label>
                    <div className="relative">
                      <LinkIcon size={14} className="absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="https://... or /path"
                        value={moduleForm.url}
                        onChange={(e) => setModuleForm({ ...moduleForm, url: e.target.value })}
                        className={`w-full border rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none ${
                          isDark
                            ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                            : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                        }`}
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="text-xs font-semibold block">Module Photo (Optional)</label>
                <div className="flex items-center gap-3">
                  {moduleForm.imageUrl && (
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-700 shrink-0">
                      <ImageWithFallback
                        src={moduleForm.imageUrl}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => moduleImageFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-xs font-semibold text-indigo-300 border border-indigo-500/30 cursor-pointer"
                      >
                        <Upload size={13} /> Upload from Gallery
                      </button>
                      {moduleForm.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setModuleForm({ ...moduleForm, imageUrl: '' })}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 text-xs font-semibold text-rose-300 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      ref={moduleImageFileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleModuleImageUpload}
                      className="sr-only"
                      aria-hidden="true"
                      tabIndex={-1}
                    />
                    <input
                      type="text"
                      placeholder="Or paste image URL (https://...)"
                      value={moduleForm.imageUrl}
                      onChange={(e) => setModuleForm({ ...moduleForm, imageUrl: e.target.value })}
                      className={`w-full border rounded-xl px-3 py-1.5 text-xs focus:outline-none ${
                        isDark
                          ? 'bg-[#090D16] border-slate-800 text-white focus:border-indigo-500'
                          : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() =>
                    setModuleForm((prev) => ({
                      ...prev,
                      normalUserVisible: !prev.normalUserVisible,
                    }))
                  }
                  className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    moduleForm.normalUserVisible
                      ? isDark
                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : isDark
                      ? 'bg-[#090D16] border-slate-800 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-xs font-bold block">
                      Show to Normal Users
                    </span>
                    <span className="text-[11px] opacity-75 block">
                      {moduleForm.normalUserVisible
                        ? 'Visible to Normal Users, VIP Users, Admins & Owner'
                        : 'Hidden from Normal Users (VIP Users, Admins & Owner only)'}
                    </span>
                  </div>
                  <div
                    className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                      moduleForm.normalUserVisible ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        moduleForm.normalUserVisible ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800/60">
              <button
                type="button"
                onClick={() => {
                  setIsAddingModule(false);
                  setEditingModuleId(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
              >
                {editingModuleId !== null ? 'Save Changes' : 'Create Module'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: DEDICATED SUB-SECTIONS MANAGER MODAL
         ===================================================================== */}
      {managingModule && (
        <div
          style={{ paddingTop: topSafePadding, paddingBottom: bottomSafeOffset }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center px-4 overflow-y-auto"
        >
          <div
            className={`w-full max-w-2xl rounded-2xl border p-6 space-y-5 shadow-2xl my-auto max-h-[88dvh] overflow-y-auto ${
              isDark ? 'bg-[#0F172A] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-800/60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 overflow-hidden shrink-0">
                  {managingModule.imageUrl ? (
                    <ImageWithFallback
                      src={managingModule.imageUrl}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Layers size={18} />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold truncate">
                    {managingModule.name.replace(/\n/g, ' ')} · Sub-Sections
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {(managingModule.subSections || []).length} items · Adding sub-sections disables the parent module link
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isAddingSubSection && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSubSectionId(null);
                      setSubSectionForm({
                        name: '',
                        desc: '',
                        tag: 'SUB',
                        tagBg: managingModule.tagBg || 'bg-[#5B63E6]',
                        iconName: managingModule.iconName || 'Sparkles',
                        iconBg: managingModule.iconBg || 'bg-indigo-600 text-white',
                        url: '',
                        imageUrl: '',
                        normalUserVisible: false,
                      });
                      setIsAddingSubSection(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
                  >
                    <Plus size={14} /> Add Sub-Section
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setManagingSubSectionsModuleId(null);
                    setIsAddingSubSection(false);
                    setEditingSubSectionId(null);
                    setConfirmDeleteSubId(null);
                  }}
                  className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                    isDark
                      ? 'border-slate-800 text-slate-400 hover:text-white'
                      : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Sub-Section Create/Edit Form */}
            {isAddingSubSection && (
              <form
                onSubmit={handleAddOrUpdateSubSection}
                className={`p-4 rounded-xl border space-y-3.5 ${
                  isDark ? 'bg-[#090D16] border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-indigo-400">
                    {editingSubSectionId !== null ? 'Edit Sub-Section' : 'New Sub-Section'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingSubSection(false);
                      setEditingSubSectionId(null);
                    }}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1">Title</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Physics Batch 2026"
                      value={subSectionForm.name}
                      onChange={(e) =>
                        setSubSectionForm({ ...subSectionForm, name: e.target.value })
                      }
                      className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${
                        isDark
                          ? 'bg-[#0F172A] border-slate-800 text-white focus:border-indigo-500'
                          : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold block mb-1">Label Tag</label>
                    <input
                      type="text"
                      placeholder="e.g. LECTURE, PDF"
                      value={subSectionForm.tag}
                      onChange={(e) =>
                        setSubSectionForm({ ...subSectionForm, tag: e.target.value })
                      }
                      className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${
                        isDark
                          ? 'bg-[#0F172A] border-slate-800 text-white focus:border-indigo-500'
                          : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold block mb-1.5">Tag Color</label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TAG_COLOR_OPTIONS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setSubSectionForm({ ...subSectionForm, tagBg: c.value })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold text-white cursor-pointer ${
                            c.value
                          } ${
                            subSectionForm.tagBg === c.value
                              ? 'ring-2 ring-white scale-105'
                              : 'opacity-65 hover:opacity-100'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold block mb-1.5">
                      Sub-Section Icon & Accent (used when no photo is set)
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {ICON_CHOICES.map(({ name, label, Icon }) => (
                        <button
                          key={name}
                          type="button"
                          title={label}
                          onClick={() =>
                            setSubSectionForm({ ...subSectionForm, iconName: name })
                          }
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            subSectionForm.iconName === name
                              ? 'bg-indigo-600 border-indigo-400 text-white'
                              : isDark
                              ? 'bg-[#0F172A] border-slate-800 text-slate-300 hover:border-slate-700'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <Icon size={14} />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ICON_BG_OPTIONS.map((bg) => (
                        <button
                          key={bg.value}
                          type="button"
                          onClick={() =>
                            setSubSectionForm({ ...subSectionForm, iconBg: bg.value })
                          }
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer ${
                            bg.value
                          } ${
                            subSectionForm.iconBg === bg.value
                              ? 'ring-2 ring-indigo-400'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold block mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Short description"
                      value={subSectionForm.desc}
                      onChange={(e) =>
                        setSubSectionForm({ ...subSectionForm, desc: e.target.value })
                      }
                      className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${
                        isDark
                          ? 'bg-[#0F172A] border-slate-800 text-white focus:border-indigo-500'
                          : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold block mb-1">Target Link URL</label>
                    <div className="relative">
                      <LinkIcon size={13} className="absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="https://... or /path"
                        value={subSectionForm.url}
                        onChange={(e) =>
                          setSubSectionForm({ ...subSectionForm, url: e.target.value })
                        }
                        className={`w-full border rounded-xl pl-8 pr-3 py-2 text-xs focus:outline-none ${
                          isDark
                            ? 'bg-[#0F172A] border-slate-800 text-white focus:border-indigo-500'
                            : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2 space-y-2">
                    <label className="text-xs font-semibold block">Sub-Section Image</label>
                    <div className="flex items-center gap-3">
                      {subSectionForm.imageUrl && (
                        <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-700 shrink-0">
                          <ImageWithFallback
                            src={subSectionForm.imageUrl}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => subSectionImageFileRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/15 text-xs font-semibold text-indigo-300 border border-indigo-500/30 cursor-pointer"
                          >
                            <Upload size={12} /> Select Photo
                          </button>
                          {subSectionForm.imageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setSubSectionForm({ ...subSectionForm, imageUrl: '' })
                              }
                              className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 text-xs font-semibold text-rose-300 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <input
                          ref={subSectionImageFileRef}
                          type="file"
                          accept="image/*"
                          onChange={handleSubSectionImageUpload}
                          className="sr-only"
                          aria-hidden="true"
                          tabIndex={-1}
                        />
                        <input
                          type="text"
                          placeholder="Or paste image URL (https://...)"
                          value={subSectionForm.imageUrl}
                          onChange={(e) =>
                            setSubSectionForm({ ...subSectionForm, imageUrl: e.target.value })
                          }
                          className={`w-full border rounded-xl px-3 py-1.5 text-xs focus:outline-none ${
                            isDark
                              ? 'bg-[#0F172A] border-slate-800 text-white focus:border-indigo-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSubSectionForm((prev) => ({
                          ...prev,
                          normalUserVisible: !prev.normalUserVisible,
                        }))
                      }
                      className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        subSectionForm.normalUserVisible
                          ? isDark
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : isDark
                          ? 'bg-[#0F172A] border-slate-800 text-slate-300'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold block">
                          Show Sub-Section to Normal Users
                        </span>
                        <span className="text-[11px] opacity-75 block">
                          {subSectionForm.normalUserVisible
                            ? 'Unlocked for Normal Users (when parent module is also enabled)'
                            : 'VIP Users, Admins & Owner only'}
                        </span>
                      </div>
                      <div
                        className={`w-10 h-5.5 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                          subSectionForm.normalUserVisible ? 'bg-emerald-500' : 'bg-slate-600'
                        }`}
                      >
                        <div
                          className={`w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                            subSectionForm.normalUserVisible ? 'translate-x-4.5' : 'translate-x-0'
                          }`}
                        />
                      </div>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingSubSection(false);
                      setEditingSubSectionId(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {editingSubSectionId !== null ? 'Save Sub-Section' : 'Add Sub-Section'}
                  </button>
                </div>
              </form>
            )}

            {/* Existing Sub-Sections List */}
            {(managingModule.subSections || []).length === 0 ? (
              <div
                className={`p-8 rounded-xl border border-dashed text-center space-y-1.5 ${
                  isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                }`}
              >
                <p className="text-xs font-semibold">0 Sub-Sections in this module</p>
                <p className="text-[11px]">
                  Click &ldquo;Add Sub-Section&rdquo; above to add cards inside this module.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(managingModule.subSections || []).map((sub, sIdx) => {
                  const SubIcon = getAdminIconComponent(sub.iconName || managingModule.iconName);
                  return (
                    <div
                      key={sub.id}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                        isDark ? 'bg-[#090D16] border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveSubSection(sIdx, 'up')}
                            disabled={sIdx === 0}
                            className={`p-1 rounded disabled:opacity-25 cursor-pointer ${
                              isDark ? 'bg-slate-800/70 text-slate-300' : 'bg-white border border-slate-200 text-slate-600'
                            }`}
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSubSection(sIdx, 'down')}
                            disabled={sIdx === (managingModule.subSections || []).length - 1}
                            className={`p-1 rounded disabled:opacity-25 cursor-pointer ${
                              isDark ? 'bg-slate-800/70 text-slate-300' : 'bg-white border border-slate-200 text-slate-600'
                            }`}
                          >
                            <ArrowDown size={11} />
                          </button>
                        </div>

                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 overflow-hidden border ${
                            sub.imageUrl
                              ? 'bg-indigo-500/10 border-slate-800'
                              : `${sub.iconBg || managingModule.iconBg || 'bg-indigo-600 text-white'} border-white/15`
                          }`}
                        >
                          {sub.imageUrl ? (
                            <ImageWithFallback
                              src={sub.imageUrl}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <SubIcon size={16} />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-bold truncate">{sub.name}</span>
                            {sub.tag && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="text-[11px] font-semibold text-indigo-400">
                                  {sub.tag}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">{sub.desc}</p>
                          {sub.url && (
                            <p className="text-[10px] text-indigo-400 truncate">{sub.url}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={() => handleToggleSubSectionNormalVisibility(sub)}
                          title={
                            sub.normalUserVisible
                              ? 'Visible to Normal Users + VIP (tap to make VIP Only)'
                              : 'VIP Only (tap to unlock for Normal Users)'
                          }
                          className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            sub.normalUserVisible
                              ? isDark
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                              : isDark
                              ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/25'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200'
                          }`}
                        >
                          {sub.normalUserVisible ? <Eye size={11} /> : <Star size={11} />}
                          <span>{sub.normalUserVisible ? 'Normal + VIP' : 'VIP Only'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateSubSection(sub)}
                          className={`p-2 rounded-lg cursor-pointer transition-colors ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                              : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                          }`}
                          title="Duplicate Sub-Section"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditSubSection(sub)}
                          className={`p-2 rounded-lg cursor-pointer transition-colors ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                              : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                          }`}
                          title="Edit Sub-Section"
                        >
                          <Edit2 size={13} />
                        </button>
                        {currentRole === 'owner' && (
                          confirmDeleteSubId === sub.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteSubSection(sub.id)}
                                className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSubId(null)}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                  isDark
                                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSubId(sub.id)}
                              className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 cursor-pointer"
                              title="Delete Sub-Section (Owner Only)"
                            >
                              <Trash2 size={13} />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
