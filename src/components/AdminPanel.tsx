import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  AppModule,
  ChatMessage,
  ChatUserProfile,
  GlassSettings,
  OwnerConfig,
  SubSectionItem,
  TeamMemberAccount,
  AdminRole,
} from '../types';
import { ChatMediaAttachment } from './ChatMediaAttachment';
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
} from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';
import {
  deleteChatHistory,
  fetchAllChatUsersFromServer,
  fetchChatUsersFromServerApi,
  markDirectChatAsRead,
  mergeChatUserLists,
  purgeUnnamedBotVisitors,
  saveGlobalConfigToFirestore,
  sendDirectChatMessage,
  subscribeToAllChatUsers,
  subscribeToChatMessages,
  togglePinChatUser,
} from '../firebase';
import { useSafeAreaOffsets } from '../utils/safeArea';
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
  onSaveModules: (modules: AppModule[]) => void;
  onSaveOwnerConfig: (config: OwnerConfig) => void;
  onResetDefaults: () => void;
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
  onSaveModules,
  onSaveOwnerConfig,
  onResetDefaults,
  onClose,
  isDark,
}) => {
  const { topSafePadding, bottomSafeOffset } = useSafeAreaOffsets(
    glassSettings?.navBarMode || 'auto'
  );
  // Authentication & Role Session State
  const [session, setSession] = useState<AdminSession | null>(() => {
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

  // Active Workspace Tab (Team members are strictly locked to 'modules')
  const [activeSubTab, setActiveSubTab] = useState<'modules' | 'chats' | 'team' | 'owner' | 'settings'>('modules');
  const currentRole: AdminRole = session?.role || 'team';
  const effectiveTab = currentRole === 'owner' ? activeSubTab : 'modules';

  // Search & filter for modules
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'all' | 'sub' | 'direct' | 'chat'>('all');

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

  // Owner-Only Chats Management State (Pin Chat, Delete Chat, Strict Read Receipts)
  const [adminChatUsersFirestore, setAdminChatUsersFirestore] = useState<ChatUserProfile[]>([]);
  const [adminChatUsersServer, setAdminChatUsersServer] = useState<ChatUserProfile[]>([]);
  const [chatSearch, setChatSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'pinned' | 'unread' | 'online'>('all');
  const [adminPinBusyId, setAdminPinBusyId] = useState<string | null>(null);
  const [confirmDeleteAdminChatId, setConfirmDeleteAdminChatId] = useState<string | null>(null);
  const [isDeletingAdminChat, setIsDeletingAdminChat] = useState(false);
  const [activeAdminChatId, setActiveAdminChatId] = useState<string | null>(null);
  const [adminThreadMessages, setAdminThreadMessages] = useState<ChatMessage[]>([]);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [isSendingAdminReply, setIsSendingAdminReply] = useState(false);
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
  }>({
    name: '',
    desc: '',
    tag: 'NEW',
    tagBg: 'bg-[#5B63E6]',
    iconName: 'Sparkles',
    iconBg: 'bg-[#1A1D27] text-white',
    url: '',
    imageUrl: '',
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
  }>({
    name: '',
    desc: '',
    tag: 'SUB',
    tagBg: 'bg-[#5B63E6]',
    iconName: 'Sparkles',
    iconBg: 'bg-indigo-600 text-white',
    url: '',
    imageUrl: '',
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
    setTimeout(() => setStatusBanner(null), 3000);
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

  const totalSubSections = useMemo(
    () => modules.reduce((acc, m) => acc + (Array.isArray(m.subSections) ? m.subSections.length : 0), 0),
    [modules]
  );

  const activeTeamCount = useMemo(
    () => teamMembers.filter((m) => m.active).length,
    [teamMembers]
  );

  // Handle Login (Strict ID + 8-Digit/Strong Password with Brute-Force Protection)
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
      token?: string;
    } | null = null;

    // 1. Verify with authoritative server auth endpoint first
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: rawId, password: rawPass }),
      });

      if (res.status === 429) {
        const data = await res.json().catch(() => ({}));
        const sec = data.retryAfterSec || 45;
        setLoginLockSeconds(sec);
        setLoginError(data.error || `Security cooldown: try again in ${sec}s.`);
        setIsLoggingIn(false);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          authResult = {
            role: data.role,
            userId: data.userId,
            displayName: data.displayName,
            token: data.token,
          };
        }
      }
    } catch {
      // Offline / static preview fallback below
    }

    // 2. Local SHA-256 salted fallback (when running static or newly updated locally)
    if (!authResult) {
      const ownerMatch = await verifyOwnerCredentialsLocal(rawId, rawPass, ownerConfig);
      if (ownerMatch) {
        authResult = {
          role: 'owner',
          userId: (ownerConfig.ownerId || 'owner').trim().toLowerCase(),
          displayName: ownerConfig.name || 'Owner',
        };
      } else {
        const matchedMember = await verifyTeamCredentialsLocal(rawId, rawPass, teamMembers);
        if (matchedMember) {
          if (!matchedMember.active) {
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
      ...(authResult.token ? { token: authResult.token } : {}),
    };
    setSession(newSession);
    if (authResult.role === 'team') {
      setActiveSubTab('modules');
    }
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
    setLoginPassword('');
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem('admin_authenticated');
    setSession(null);
    setLoginPassword('');
    setLoginError('');
  };

  // High performance Canvas Compression (< 380px JPEG) to prevent Firestore 1MB limits
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(event.target?.result as string);

          let width = img.width;
          let height = img.height;
          const maxDim = 380;

          if (width > height) {
            if (width > maxDim) {
              height *= maxDim / width;
              width = maxDim;
            }
          } else {
            if (height > maxDim) {
              width *= maxDim / height;
              height = maxDim;
            }
          }

          canvas.width = Math.round(width);
          canvas.height = Math.round(height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.55));
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const handleOwnerAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast('Selected photo is too large (max 8MB).');
      e.target.value = '';
      return;
    }
    try {
      const compressedBase64 = await compressImage(file);
      setOwnerAvatarUrl(compressedBase64);
    } catch (err) {
      console.error(err);
      showToast('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleModuleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast('Selected image is too large (max 8MB).');
      e.target.value = '';
      return;
    }
    try {
      const compressedBase64 = await compressImage(file);
      setModuleForm((prev) => ({ ...prev, imageUrl: compressedBase64 }));
    } catch (err) {
      console.error(err);
      showToast('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleSubSectionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast('Selected image is too large (max 8MB).');
      e.target.value = '';
      return;
    }
    try {
      const compressedBase64 = await compressImage(file);
      setSubSectionForm((prev) => ({ ...prev, imageUrl: compressedBase64 }));
    } catch (err) {
      console.error(err);
      showToast('Failed to process sub-section image.');
    }
    e.target.value = '';
  };

  // Save Owner Profile & Credentials (Owner Only - Enforces 8+ Digit Hashed Password)
  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentRole !== 'owner') return;
    setOwnerCredentialError('');

    const prevOwnerId = (ownerConfig.ownerId || 'owner').trim().toLowerCase();
    const cleanOwnerId = customOwnerId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'owner';
    const rawNewPass = newAdminPin.trim();

    let nextHash = ownerConfig.ownerPasswordHash || DEFAULT_OWNER_PASSWORD_HASH;
    if (cleanOwnerId !== prevOwnerId && !rawNewPass) {
      setOwnerCredentialError('Enter your 8-digit password to confirm changing Owner Login ID.');
      return;
    }

    if (rawNewPass) {
      const check = validateStrongPassword(rawNewPass);
      if (!check.valid) {
        setOwnerCredentialError(check.reason || 'Password must be at least 8 digits/characters.');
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
    onSaveOwnerConfig(updated);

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
    setSavedSuccess(true);
    showToast('Settings saved with SHA-256 security!');
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  // Team Management Handlers (Owner Only - Enforces 8+ Char Hashed Passwords)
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
      setTeamError(strength.reason || 'Team password must be at least 8 characters.');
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
    onSaveOwnerConfig(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      })
    );

    setLastCreatedCreds({ id: newId, userId: cleanUserId, password: cleanPass });
    setNewMemberName('');
    setNewMemberUserId('');
    setNewMemberPassword('');
    showToast(`Team account @${cleanUserId} created (hashed).`);
  };

  const handleToggleTeamMemberActive = (id: string) => {
    if (currentRole !== 'owner') return;
    const updatedMembers = teamMembers.map((m) =>
      m.id === id ? { ...m, active: !m.active } : m
    );
    onSaveOwnerConfig(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      })
    );
  };

  const handleDeleteTeamMember = (id: string, name: string) => {
    if (currentRole !== 'owner') return;
    const updatedMembers = teamMembers.filter((m) => m.id !== id);
    onSaveOwnerConfig(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      })
    );
    setConfirmDeleteMemberId(null);
    if (resetPasswordMemberId === id) {
      setResetPasswordMemberId(null);
      setResetPasswordValue('');
    }
    showToast(`Removed ${name} from team.`);
  };

  const handleResetTeamMemberPassword = async (member: TeamMemberAccount) => {
    if (currentRole !== 'owner') return;
    setResetPasswordError('');
    const cleanPass = resetPasswordValue.trim();
    const strength = validateStrongPassword(cleanPass);
    if (!strength.valid) {
      setResetPasswordError(strength.reason || 'Password must be at least 8 characters.');
      return;
    }
    const passwordHash = await hashCredential(member.userId, cleanPass);
    const updatedMembers = teamMembers.map((m) =>
      m.id === member.id ? { ...m, passwordHash } : m
    );
    onSaveOwnerConfig(
      sanitizeOwnerConfigForPublicSync({
        ...ownerConfig,
        teamMembers: updatedMembers,
      })
    );
    setLastCreatedCreds({
      id: member.id,
      userId: member.userId,
      password: cleanPass,
    });
    setResetPasswordMemberId(null);
    setResetPasswordValue('');
    showToast(`Password updated for @${member.userId}.`);
  };

  // Owner-Only Chats Subscription (doomloaded: only active when Owner opens 'chats' tab)
  useEffect(() => {
    if (!session?.authenticated || currentRole !== 'owner' || effectiveTab !== 'chats') {
      return;
    }

    let cancelled = false;
    setIsSyncingChats(true);

    const unsubUsers = subscribeToAllChatUsers((users) => {
      if (!cancelled) {
        setAdminChatUsersFirestore(users);
        setIsSyncingChats(false);
      }
    });

    const loadServerChats = async () => {
      try {
        await purgeUnnamedBotVisitors({ ownerToken: session.token }).catch(() => 0);
        const [fsUsers, apiResult] = await Promise.all([
          fetchAllChatUsersFromServer(),
          fetchChatUsersFromServerApi(session.token),
        ]);
        if (!cancelled) {
          if (fsUsers.length > 0) setAdminChatUsersFirestore(fsUsers);
          if (apiResult.users.length > 0) setAdminChatUsersServer(apiResult.users);
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (!cancelled) setIsSyncingChats(false);
      }
    };

    void loadServerChats();

    return () => {
      cancelled = true;
      unsubUsers();
    };
  }, [session?.authenticated, session?.token, currentRole, effectiveTab]);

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

  const mergedAdminChatUsers = useMemo(
    () => mergeChatUserLists(adminChatUsersFirestore, adminChatUsersServer),
    [adminChatUsersFirestore, adminChatUsersServer]
  );

  const filteredAdminChatUsers = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    return mergedAdminChatUsers.filter((u) => {
      if (chatFilter === 'pinned' && !u.pinnedByAdmin) return false;
      if (chatFilter === 'unread' && (u.unreadByAdmin || 0) <= 0) return false;
      if (chatFilter === 'online' && !u.isOnline) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        (u.lastMessageText || '').toLowerCase().includes(q)
      );
    });
  }, [mergedAdminChatUsers, chatSearch, chatFilter]);

  const activeAdminChatUser = useMemo(
    () => mergedAdminChatUsers.find((u) => u.userId === activeAdminChatId) || null,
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
      await purgeUnnamedBotVisitors({ ownerToken: session?.token }).catch(() => 0);
      const [fsUsers, apiResult] = await Promise.all([
        fetchAllChatUsersFromServer(),
        fetchChatUsersFromServerApi(session?.token),
      ]);
      setAdminChatUsersFirestore(fsUsers);
      setAdminChatUsersServer(apiResult.users);
      showToast('Chats synced!');
    } catch {
      showToast('Failed to sync chats.');
    } finally {
      setIsSyncingChats(false);
    }
  };

  const zeroMsgLinuxBotsCount = useMemo(
    () =>
      mergedAdminChatUsers.filter(
        (u) =>
          !u.pinnedByAdmin &&
          !u.lastMessageAt &&
          !u.lastMessageText &&
          typeof u.deviceLabel === 'string' &&
          /\bLinux\b/i.test(u.deviceLabel)
      ).length,
    [mergedAdminChatUsers]
  );

  const handleAdminCleanLinuxBots = async () => {
    if (currentRole !== 'owner' || isSyncingChats) return;
    setIsSyncingChats(true);
    try {
      const removed = await purgeUnnamedBotVisitors({
        ownerToken: session?.token,
        includeZeroMessageLinux: true,
      });
      const [fsUsers, apiResult] = await Promise.all([
        fetchAllChatUsersFromServer(),
        fetchChatUsersFromServerApi(session?.token),
      ]);
      setAdminChatUsersFirestore(fsUsers);
      setAdminChatUsersServer(apiResult.users);
      showToast(
        removed > 0
          ? `Removed ${removed} Linux/bot visitor${removed === 1 ? '' : 's'}.`
          : 'No bot visitors found.'
      );
    } catch {
      showToast('Could not clean bot visitors.');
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
      setAdminChatUsersServer((prev) =>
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
        mode: 'admin_delete',
        ownerToken: session?.token,
      });
      setAdminChatUsersFirestore((prev) => prev.filter((u) => u.userId !== chatId));
      setAdminChatUsersServer((prev) => prev.filter((u) => u.userId !== chatId));
      if (activeAdminChatId === chatId) {
        setActiveAdminChatId(null);
        setAdminThreadMessages([]);
      }
      setConfirmDeleteAdminChatId(null);
      showToast('Chat & messages permanently deleted.');
    } catch {
      showToast('Failed to delete chat.');
    } finally {
      setIsDeletingAdminChat(false);
    }
  };

  const handleAdminSendQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      currentRole !== 'owner' ||
      !activeAdminChatId ||
      !adminReplyText.trim() ||
      isSendingAdminReply
    ) {
      return;
    }
    const textToSend = adminReplyText.trim();
    setAdminReplyText('');
    setIsSendingAdminReply(true);
    try {
      await sendDirectChatMessage({
        chatId: activeAdminChatId,
        text: textToSend,
        senderName: ownerConfig.name || 'Owner',
        senderRole: 'admin',
      });
    } catch {
      setAdminReplyText(textToSend);
      showToast('Failed to send reply.');
    } finally {
      setIsSendingAdminReply(false);
    }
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
        subSections: [],
      };
      updatedModules = [...modules, newModule];
    }

    onSaveModules(updatedModules);
    setModuleForm({
      name: '',
      desc: '',
      tag: 'NEW',
      tagBg: 'bg-[#5B63E6]',
      iconName: 'Sparkles',
      iconBg: 'bg-[#1A1D27] text-white',
      url: '',
      imageUrl: '',
    });
    setIsAddingModule(false);
    setEditingModuleId(null);
    showToast(editingModuleId !== null ? 'Module updated.' : 'New module added.');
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
    onSaveModules(updated);
    showToast(`Duplicated "${mod.name.replace(/\n/g, ' ')}".`);
  };

  const handleDeleteModule = (id: number) => {
    const filtered = modules.filter((m) => m.id !== id);
    if (managingSubSectionsModuleId === id) {
      setManagingSubSectionsModuleId(null);
    }
    setConfirmDeleteModuleId(null);
    onSaveModules(filtered);
    showToast('Module deleted.');
  };

  const handleMoveModule = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= modules.length) return;

    const copy = [...modules];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;

    onSaveModules(copy);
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
      };
      updatedSubs = [...currentSubs, newSub];
    }

    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, url: '', subSections: updatedSubs } : m
    );
    onSaveModules(updatedModules);
    setSubSectionForm({
      name: '',
      desc: '',
      tag: 'SUB',
      tagBg: managingModule.tagBg || 'bg-[#5B63E6]',
      iconName: managingModule.iconName || 'Sparkles',
      iconBg: managingModule.iconBg || 'bg-indigo-600 text-white',
      url: '',
      imageUrl: '',
    });
    setIsAddingSubSection(false);
    setEditingSubSectionId(null);
    showToast('Sub-section saved.');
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
    onSaveModules(updatedModules);
    showToast(`Duplicated "${sub.name.replace(/\n/g, ' ')}".`);
  };

  const handleDeleteSubSection = (subId: number) => {
    if (!managingModule) return;
    const currentSubs = Array.isArray(managingModule.subSections) ? managingModule.subSections : [];
    const updatedSubs = currentSubs.filter((s) => s.id !== subId);
    const updatedModules = modules.map((m) =>
      m.id === managingModule.id ? { ...m, subSections: updatedSubs } : m
    );
    setConfirmDeleteSubId(null);
    onSaveModules(updatedModules);
    showToast('Sub-section removed.');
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
    onSaveModules(updatedModules);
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
    });
    setIsAddingSubSection(true);
  };

  // Publish & Backup Helpers
  const handlePublishToPublic = async () => {
    setIsPublishing(true);
    const safeOwner = sanitizeOwnerConfigForPublicSync(ownerConfig);
    try {
      await saveGlobalConfigToFirestore(safeOwner, modules, Date.now());
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;
      const res = await fetch('/api/admin/publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setPublishSuccess(true);
        showToast('Published live for all users!');
        setTimeout(() => setPublishSuccess(false), 3000);
      } else {
        setPublishSuccess(true);
        showToast('Synced to Cloud Firestore!');
        setTimeout(() => setPublishSuccess(false), 3000);
      }
    } catch {
      setPublishSuccess(true);
      showToast('Synced to Cloud Firestore!');
      setTimeout(() => setPublishSuccess(false), 3000);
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
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Portal_Backup_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
          onSaveOwnerConfig(safeOwner);
          onSaveModules(parsed.modules);
          setOwnerName(safeOwner.name);
          setOwnerAvatarUrl(safeOwner.avatarUrl);
          setOwnerTitle(safeOwner.title);
          setOwnerBio(safeOwner.bio);
          setQuote(safeOwner.quote);
          setQuoteAuthor(safeOwner.quoteAuthor);
          setCustomOwnerId(safeOwner.ownerId || 'owner');
          setNewAdminPin('');

          await saveGlobalConfigToFirestore(safeOwner, parsed.modules);
          showToast('Backup restored and synced!');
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
        style={{ paddingTop: topSafePadding, paddingBottom: bottomSafeOffset }}
        className={`min-h-screen flex items-center justify-center px-4 font-sans ${
          isDark ? 'bg-[#090D16] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
        }`}
      >
        <div
          className={`w-full max-w-md rounded-2xl border p-7 sm:p-8 shadow-xl space-y-6 ${
            isDark ? 'bg-[#0F172A] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div
                className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border ${
                  isDark
                    ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                    : 'bg-indigo-50 text-indigo-600 border-indigo-100'
                }`}
              >
                <Lock size={20} />
              </div>
              <button
                type="button"
                onClick={onClose}
                className={`text-xs font-medium inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors ${
                  isDark
                    ? 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/60'
                    : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ArrowLeft size={13} /> Back to Portal
              </button>
            </div>

            <h1 className="text-xl font-bold tracking-tight pt-2">Admin & Team Sign In</h1>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Enter your Login ID and Password. Owners have full system control; Team accounts have Home Page editing access.
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Login ID / Username
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                placeholder={`Enter "${ownerConfig.ownerId || 'owner'}" or team ID`}
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                disabled={loginLockSeconds > 0 || isLoggingIn}
                className={`w-full border rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus:outline-none ${
                  isDark
                    ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                className={`text-xs font-semibold block ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                8-Digit Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Enter 8-digit password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  disabled={loginLockSeconds > 0 || isLoggingIn}
                  className={`w-full border rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-mono transition-colors focus:outline-none ${
                    isDark
                      ? 'bg-[#090D16] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute inset-y-0 right-0 pr-3 flex items-center ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {loginLockSeconds > 0 && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-semibold">
                <ShieldAlert size={15} className="shrink-0" />
                <span>Brute-force lock active. Retry in {loginLockSeconds}s.</span>
              </div>
            )}

            {loginError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium">
                <AlertCircle size={15} className="shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLockSeconds > 0 || isLoggingIn}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Unlock size={16} /> {isLoggingIn ? 'Verifying...' : 'Sign In to Workspace'}
            </button>
          </form>

          <div
            className={`pt-4 border-t text-xs space-y-1.5 ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">Owner Access</span>
              <span>Full Portal, Team & Profile Control</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold">Team Member Access</span>
              <span>Home Page Modules & Sub-Sections Only</span>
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
              className={`flex items-center justify-between px-3.5 py-2 rounded-xl border text-xs ${
                isDark
                  ? 'bg-[#0F172A] border-slate-800 text-slate-300'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <span className="font-medium">
                Signed in as <strong>{session.displayName}</strong> (@{session.userId})
              </span>
              <span className={isDark ? 'text-indigo-400 font-semibold' : 'text-indigo-600 font-semibold'}>
                Home Page Editor Access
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
            {/* Toolbar: Search + Stats + Add Module Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">Home Page Modules</h2>
                <p className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {modules.length} Modules · {totalSubSections} Sub-Sections · Showing {filteredModules.length}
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

                          {confirmDeleteModuleId === mod.id ? (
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
                              title="Delete Module"
                            >
                              <Trash2 size={14} />
                            </button>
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
            TAB 1B: DIRECT CHATS MANAGEMENT — PIN CHAT & DELETE CHAT (OWNER ONLY)
           =================================================================== */}
        {effectiveTab === 'chats' && currentRole === 'owner' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">Direct Chats Manager</h2>
                <p className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {mergedAdminChatUsers.length} tracked chats ·{' '}
                  {mergedAdminChatUsers.filter((u) => u.pinnedByAdmin).length} pinned · Pin priority threads to top or delete chats permanently.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search
                    size={14}
                    className={`absolute left-3 top-1/2 -translate-y-1/2 ${
                      isDark ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  />
                  <input
                    type="text"
                    placeholder="Search user name, ID, message..."
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    className={`w-full border rounded-xl pl-8 pr-8 py-2 text-xs transition-colors focus:outline-none ${
                      isDark
                        ? 'bg-[#0F172A] border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                        : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
                    }`}
                  />
                  {chatSearch && (
                    <button
                      type="button"
                      onClick={() => setChatSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleAdminRefreshChats}
                  disabled={isSyncingChats}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    isDark
                      ? 'bg-[#0F172A] border-slate-800 text-slate-200 hover:border-slate-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw size={13} className={isSyncingChats ? 'animate-spin' : ''} />
                  <span>{isSyncingChats ? 'Syncing...' : 'Sync'}</span>
                </button>

                {zeroMsgLinuxBotsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleAdminCleanLinuxBots}
                    disabled={isSyncingChats}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isDark
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-300 hover:bg-rose-500/25'
                        : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    <Trash2 size={13} />
                    <span>Clean Bots ({zeroMsgLinuxBotsCount})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  ['all', 'All Chats'],
                  ['pinned', 'Pinned'],
                  ['unread', 'Unread'],
                  ['online', 'Online Now'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChatFilter(key)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    chatFilter === key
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

            {filteredAdminChatUsers.length === 0 ? (
              <div
                className={`p-10 rounded-2xl border border-dashed text-center space-y-2 ${
                  isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                }`}
              >
                <MessageCircle size={26} className="mx-auto text-indigo-400 opacity-80" />
                <p className="text-sm font-semibold">No chats match this filter</p>
                <p className="text-xs">
                  Users and site visitors appear here automatically as soon as they visit or message.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left Column: Chat List */}
                <div className={`${activeAdminChatUser ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-2.5`}>
                  {filteredAdminChatUsers.map((u) => {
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
                            : u.pinnedByAdmin
                            ? isDark
                              ? 'bg-[#0F172A] border-amber-500/30'
                              : 'bg-amber-50/35 border-amber-200'
                            : isDark
                            ? 'bg-[#0F172A] border-slate-800'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveAdminChatId(isSelected ? null : u.userId)
                            }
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
                                @{u.userId} · {u.deviceLabel || 'Device'} · {u.visitCount || 1} visits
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
                                setActiveAdminChatId(isSelected ? null : u.userId)
                              }
                              title="View & Reply"
                              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-indigo-600 text-white'
                                  : isDark
                                  ? 'bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25'
                                  : 'bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                              }`}
                            >
                              <MessageCircle size={13} />
                              <span className="hidden sm:inline">
                                {isSelected ? 'Close' : 'Open'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteAdminChatId(isConfirming ? null : u.userId)
                              }
                              title="Delete chat"
                              aria-label="Delete chat"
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
                              Delete {u.name} &amp; all messages?
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isDeletingAdminChat}
                                onClick={() => handleAdminDeleteChat(u.userId)}
                                className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                              >
                                {isDeletingAdminChat ? 'Deleting...' : 'Delete'}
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
                    className={`lg:col-span-6 p-4 rounded-2xl border flex flex-col space-y-3 ${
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

                      <button
                        type="button"
                        onClick={() => setActiveAdminChatId(null)}
                        aria-label="Close thread"
                        className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center cursor-pointer ${
                          isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <X size={15} />
                      </button>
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
                                {msg.text && (
                                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                                )}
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
                        disabled={isSendingAdminReply || !adminReplyText.trim()}
                        className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Send size={13} />
                        <span>Send</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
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
                  Team members can sign in with their ID & Password to edit only the Home Page modules and sub-sections.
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
                        const randomPass = `tm${Math.floor(100000 + Math.random() * 900000)}`;
                        setNewMemberPassword(randomPass);
                      }}
                      className="text-[11px] font-semibold text-indigo-400 hover:underline cursor-pointer"
                    >
                      Generate 8-Char Password
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Enter 8+ char password"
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
                    Use the form on the left to create an ID and 8+ char password for your team members.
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
                                  setResetPasswordValue(`tm${Math.floor(100000 + Math.random() * 900000)}`);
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
                              placeholder="New 8+ char password"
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
                  className="hidden"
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
                  <CheckCircle2 size={14} /> SHA-256 + HMAC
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
                      New 8-Digit+ Master Password
                    </label>
                    <input
                      type="password"
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                      placeholder="Leave blank to keep current 8-digit password"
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
                      className="hidden"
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
                          className="hidden"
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

                      <div className="flex items-center gap-1.5 shrink-0">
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
                        {confirmDeleteSubId === sub.id ? (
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
                            title="Delete Sub-Section"
                          >
                            <Trash2 size={13} />
                          </button>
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
