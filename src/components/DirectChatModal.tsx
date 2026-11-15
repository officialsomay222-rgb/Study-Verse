import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Send,
  MessageCircle,
  ShieldCheck,
  CheckCheck,
  UserPlus,
  Lock,
  RefreshCw,
  Copy,
  Check,
  X,
  Activity,
  Clock,
  Globe,
  MonitorSmartphone,
  ChevronDown,
  ChevronUp,
  Pin,
  PinOff,
  Trash2,
  ArrowDown,
  Plus,
  Loader2,
  Image as ImageIcon,
  FileText,
  FolderOpen,
  Palette,
  RotateCcw,
  RotateCw,
  Users,
  MoreVertical,
} from 'lucide-react';
import {
  AppModule,
  ChatMessage,
  ChatUserProfile,
  GlassSettings,
  OwnerConfig,
  TeamChatAccessState,
  UserConfig,
} from '../types';
import {
  deleteChatHistory,
  fetchAllChatUsersFromServer,
  getCachedChatMessagesSync,
  getOrCreateDeviceUserId,
  getTeamAdminChatId,
  hasLoadedChatMessagesOnce,
  isAuthorizedDirectChatUser,
  isFirestoreWriteQuotaExhausted,
  isTeamAdminChatId,
  markDirectChatAsRead,
  sendDirectChatMessage,
  subscribeToChatMessages,
  togglePinChatUser,
  updateChatUserWallpaper,
} from '../firebase';
import { ImageWithFallback } from './ImageWithFallback';
import { ChatMediaAttachment } from './ChatMediaAttachment';
import { sanitizeDisplayText } from '../utils/security';
import { useSafeAreaOffsets } from '../utils/safeArea';
import { compressImageFileLightweight } from '../utils/imageProcessor';
import {
  ChatMediaType,
  getFileExtensionBadge,
  isMediaEnabledForUser,
  isValidImageSrc,
  prepareAndStoreChatMedia,
  StoredChatMedia,
  waitForMediaUploadReady,
} from '../utils/chatMediaStorage';

interface DirectChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  module?: AppModule | null;
  user: UserConfig;
  ownerConfig: OwnerConfig;
  onSaveOwnerConfig?: (newConfig: OwnerConfig) => Promise<boolean | void> | void;
  isSuperProfile: boolean;
  superProfileToken?: string;
  teamChatAccess?: TeamChatAccessState | null;
  chatUsers: ChatUserProfile[];
  myChatStatus?: ChatUserProfile | null;
  glassSettings?: GlassSettings;
  onUsersSynced?: (
    firestoreUsers?: ChatUserProfile[],
    serverUsers?: ChatUserProfile[],
    isFullSync?: boolean
  ) => void;
  onUserDeleted?: (userId: string) => void;
  onOpenNameModal: () => void;
  onOpenSuperProfile?: () => void;
  onOpenTeamChatAuth?: () => void;
  isDark: boolean;
}

const CHAT_WALLPAPER_PRESETS: Array<{
  id: string;
  label: string;
  previewBg: string;
  darkCss: string;
  lightCss: string;
}> = [
  {
    id: 'preset:default',
    label: 'Default Clean',
    previewBg: 'linear-gradient(135deg, #060913 0%, #10172C 100%)',
    darkCss: '',
    lightCss: '',
  },
  {
    id: 'preset:midnight-aurora',
    label: 'Midnight Aurora',
    previewBg: 'linear-gradient(135deg, #1E1B4B 0%, #064E3B 100%)',
    darkCss:
      'radial-gradient(circle at 18% 18%, rgba(79,70,229,0.34), transparent 55%), radial-gradient(circle at 82% 78%, rgba(16,185,129,0.26), transparent 55%), linear-gradient(160deg, #050814 0%, #0B132B 55%, #06121E 100%)',
    lightCss:
      'radial-gradient(circle at 18% 18%, rgba(99,102,241,0.18), transparent 55%), radial-gradient(circle at 82% 78%, rgba(16,185,129,0.16), transparent 55%), linear-gradient(160deg, #EEF2FF 0%, #ECFEFF 55%, #F0FDF4 100%)',
  },
  {
    id: 'preset:royal-nebula',
    label: 'Royal Nebula',
    previewBg: 'linear-gradient(135deg, #3B0764 0%, #1E3A8A 100%)',
    darkCss:
      'radial-gradient(circle at 78% 20%, rgba(168,85,247,0.32), transparent 52%), radial-gradient(circle at 22% 80%, rgba(59,130,246,0.28), transparent 55%), linear-gradient(145deg, #090516 0%, #170E30 55%, #070C1F 100%)',
    lightCss:
      'radial-gradient(circle at 78% 20%, rgba(168,85,247,0.18), transparent 52%), radial-gradient(circle at 22% 80%, rgba(59,130,246,0.16), transparent 55%), linear-gradient(145deg, #FAF5FF 0%, #EEF2FF 55%, #F0F9FF 100%)',
  },
  {
    id: 'preset:emerald-matrix',
    label: 'Emerald Matrix',
    previewBg: 'linear-gradient(135deg, #022C22 0%, #0F766E 100%)',
    darkCss:
      'radial-gradient(circle at 50% 18%, rgba(16,185,129,0.28), transparent 56%), radial-gradient(circle at 80% 82%, rgba(6,182,212,0.22), transparent 52%), linear-gradient(180deg, #03110E 0%, #071F1A 55%, #040C10 100%)',
    lightCss:
      'radial-gradient(circle at 50% 18%, rgba(16,185,129,0.18), transparent 56%), linear-gradient(180deg, #ECFDF5 0%, #F0FDFA 55%, #F8FAFC 100%)',
  },
  {
    id: 'preset:sunset-silk',
    label: 'Sunset Dusk',
    previewBg: 'linear-gradient(135deg, #4C0519 0%, #78350F 100%)',
    darkCss:
      'radial-gradient(circle at 80% 24%, rgba(244,63,94,0.28), transparent 52%), radial-gradient(circle at 22% 76%, rgba(245,158,11,0.22), transparent 55%), linear-gradient(155deg, #16060F 0%, #1F1022 55%, #090A14 100%)',
    lightCss:
      'radial-gradient(circle at 80% 24%, rgba(244,63,94,0.15), transparent 52%), radial-gradient(circle at 22% 76%, rgba(245,158,11,0.14), transparent 55%), linear-gradient(155deg, #FFF1F2 0%, #FFFBEB 55%, #F8FAFC 100%)',
  },
  {
    id: 'preset:oled-cosmos',
    label: 'OLED Pitch Black',
    previewBg: 'linear-gradient(135deg, #000000 0%, #111827 100%)',
    darkCss:
      'radial-gradient(circle at 50% 30%, rgba(99,102,241,0.14), transparent 60%), #000000',
    lightCss:
      'radial-gradient(circle at 50% 30%, rgba(99,102,241,0.10), transparent 60%), #E2E8F0',
  },
];

function resolveChatWallpaperStyle(
  wallpaperUrl: string | undefined,
  isDark: boolean
): React.CSSProperties | undefined {
  const clean = (wallpaperUrl || '').trim();
  if (!clean || clean === 'preset:default') return undefined;

  if (clean.startsWith('preset:')) {
    const preset = CHAT_WALLPAPER_PRESETS.find((p) => p.id === clean);
    if (!preset) return undefined;
    const bg = isDark ? preset.darkCss : preset.lightCss;
    return bg ? { background: bg } : undefined;
  }

  if (
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(clean) ||
    /^https?:\/\//i.test(clean)
  ) {
    const overlay = isDark
      ? 'linear-gradient(180deg, rgba(6,9,19,0.62) 0%, rgba(6,9,19,0.74) 100%)'
      : 'linear-gradient(180deg, rgba(242,245,250,0.66) 0%, rgba(242,245,250,0.78) 100%)';
    return {
      backgroundImage: `${overlay}, url("${clean}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    };
  }
  return undefined;
}

function formatTimeShort(ts?: number): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatDateTimeCompact(ts?: number): string {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 45_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  const d = new Date(ts);
  const now = new Date();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) {
    return `Today ${timeStr}`;
  }
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

function formatDurationSec(sec?: number): string {
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const remSec = s % 60;
  if (mins < 60) return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

function formatMsgTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDayDivider(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export const DirectChatModal: React.FC<DirectChatModalProps> = ({
  isOpen,
  onClose,
  module,
  user,
  ownerConfig,
  onSaveOwnerConfig,
  isSuperProfile,
  superProfileToken,
  teamChatAccess = null,
  chatUsers,
  myChatStatus,
  glassSettings,
  onUsersSynced,
  onUserDeleted,
  onOpenNameModal,
  onOpenSuperProfile,
  onOpenTeamChatAuth,
  isDark,
}) => {
  const rawDeviceUserId = useMemo(() => getOrCreateDeviceUserId(user.userId), [user.userId]);
  const isTeamChatVerified = Boolean(
    !isSuperProfile && teamChatAccess?.activated && teamChatAccess.chatId
  );
  const myUserId = useMemo(
    () =>
      isTeamChatVerified && teamChatAccess?.chatId
        ? teamChatAccess.chatId
        : rawDeviceUserId,
    [isTeamChatVerified, teamChatAccess?.chatId, rawDeviceUserId]
  );
  const effectiveUserName = useMemo(
    () =>
      isTeamChatVerified && teamChatAccess?.name
        ? teamChatAccess.name
        : user.name,
    [isTeamChatVerified, teamChatAccess?.name, user.name]
  );
  const isAuthorizedMember = useMemo(
    () => isAuthorizedDirectChatUser(myUserId),
    [myUserId]
  );
  const canUseDirectChat = isSuperProfile || isAuthorizedMember;
  const isLowEnd = Boolean(glassSettings?.lowEndPerformanceMode);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [chatViewMode, setChatViewMode] = useState<'chats' | 'console'>('chats');
  const [showThreadTelemetry, setShowThreadTelemetry] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    getCachedChatMessagesSync(isAuthorizedMember ? myUserId : null)
  );
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [visibleMessageLimit, setVisibleMessageLimit] = useState<number>(200);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteChatId, setConfirmDeleteChatId] = useState<string | null>(null);
  const [isDeletingChat, setIsDeletingChat] = useState(false);
  const [pinBusyId, setPinBusyId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [stagedMedia, setStagedMedia] = useState<StoredChatMedia | null>(null);
  const [stagedImageBlobUrl, setStagedImageBlobUrl] = useState<string>('');
  const [stagedPreviewError, setStagedPreviewError] = useState(false);
  const [isPreparingMedia, setIsPreparingMedia] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showSwitchChatMenu, setShowSwitchChatMenu] = useState(false);
  const [showOwnerTopMenu, setShowOwnerTopMenu] = useState(false);
  const [showThreadMenu, setShowThreadMenu] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [isSavingWallpaper, setIsSavingWallpaper] = useState(false);
  const [wallpaperUrlDraft, setWallpaperUrlDraft] = useState('');

  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const wallpaperFileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const switchChatMenuRef = useRef<HTMLDivElement>(null);
  const ownerTopMenuRef = useRef<HTMLDivElement>(null);
  const threadMenuRef = useRef<HTMLDivElement>(null);
  const composerBoxRef = useRef<HTMLDivElement>(null);
  const bottomSpacerRef = useRef<HTMLDivElement>(null);
  const lastBottomPaddingRef = useRef<number>(100);

  const { topSafePadding, bottomSafeOffset } = useSafeAreaOffsets(
    glassSettings?.navBarMode || 'auto'
  );

  // Keep EVERY component 100% static (header, background, messages container, telemetry) inside fixed inset-0,
  // move ONLY chatinput via GPU translate3d to sit 8px above the soft keyboard,
  // AND dynamically adjust messagesScrollRef bottom clearance + scroll position so latest messages NEVER hide behind the keyboard.
  const baseViewportHeightRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerHeight : 0
  );
  const recoveryTimersRef = useRef<number[]>([]);
  const [viewportMetrics, setViewportMetrics] = useState<{
    composerTranslateY: number;
    isKeyboardOpen: boolean;
    messagesBottomPaddingPx: number;
  }>({
    composerTranslateY: 0,
    isKeyboardOpen: false,
    messagesBottomPaddingPx: 100,
  });

  const clearRecoveryTimers = useCallback(() => {
    recoveryTimersRef.current.forEach((id) => window.clearTimeout(id));
    recoveryTimersRef.current = [];
  }, []);

  const syncVisualViewport = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
    if (document.documentElement.scrollTop !== 0) {
      document.documentElement.scrollTop = 0;
    }

    const vv = window.visualViewport;
    const layoutH = window.innerHeight || document.documentElement.clientHeight || 0;
    const vvH = vv ? Math.round(vv.height) : layoutH;
    const vvOffsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

    if (vvH > baseViewportHeightRef.current) {
      baseViewportHeightRef.current = vvH;
    }
    if (layoutH > baseViewportHeightRef.current) {
      baseViewportHeightRef.current = layoutH;
    }

    const refMax = Math.max(baseViewportHeightRef.current, layoutH);
    const totalShrink = refMax - vvH;
    const activeInputFocused = document.activeElement === inputRef.current;

    const spacerH = bottomSpacerRef.current?.offsetHeight || 16;
    const composerH = composerBoxRef.current?.offsetHeight || 58;
    const kbOverlapFromBottom = Math.max(0, Math.round(layoutH - vvH - vvOffsetTop));
    const kbOpen =
      kbOverlapFromBottom > 85 ||
      totalShrink > 115 ||
      (activeInputFocused && (totalShrink > 60 || kbOverlapFromBottom > 24));

    let composerTranslateY = 0;
    if (kbOpen) {
      if (kbOverlapFromBottom > 24) {
        // overlays-content / pan mode: lift ONLY chatinput from its resting bottomSafeOffset to 8px above keyboard
        composerTranslateY = -Math.max(0, kbOverlapFromBottom + 8 - spacerH);
      } else {
        // adjustResize fallback: layout bottom already sits at keyboard top; keep 8px gap instead of tall capsule offset
        composerTranslateY = Math.max(0, spacerH - 8);
      }
    } else if (vvH >= layoutH - 20) {
      baseViewportHeightRef.current = Math.max(vvH, layoutH);
    }

    // Exact distance from bottom of messagesScrollRef to 10px above the top edge of chatinput
    const composerBottomFromContainer = Math.max(8, spacerH - composerTranslateY);
    const messagesBottomPaddingPx = Math.round(
      composerBottomFromContainer + composerH + 12
    );

    const scrollEl = messagesScrollRef.current;
    if (scrollEl) {
      const prevPadding = lastBottomPaddingRef.current;
      const distFromBottomBefore =
        scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
      const wasNearBottom = distFromBottomBefore <= 180 || activeInputFocused;

      scrollEl.style.paddingBottom = `${messagesBottomPaddingPx}px`;
      lastBottomPaddingRef.current = messagesBottomPaddingPx;

      if (messagesBottomPaddingPx > prevPadding && wasNearBottom) {
        scrollEl.scrollTop = scrollEl.scrollHeight;
      }
    }

    setViewportMetrics((prev) => {
      if (
        prev.composerTranslateY === composerTranslateY &&
        prev.isKeyboardOpen === kbOpen &&
        prev.messagesBottomPaddingPx === messagesBottomPaddingPx
      ) {
        return prev;
      }
      return {
        composerTranslateY,
        isKeyboardOpen: kbOpen,
        messagesBottomPaddingPx,
      };
    });
  }, []);

  const scheduleViewportSyncBurst = useCallback(() => {
    clearRecoveryTimers();
    syncVisualViewport();
    const delays = [40, 120, 240, 380, 520];
    recoveryTimersRef.current = delays.map((ms) =>
      window.setTimeout(() => {
        syncVisualViewport();
      }, ms)
    );
  }, [clearRecoveryTimers, syncVisualViewport]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const savedWindowScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (savedWindowScrollY !== 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }

    const handleOrientationReset = () => {
      baseViewportHeightRef.current =
        window.visualViewport?.height || window.innerHeight || 0;
      scheduleViewportSyncBurst();
    };

    const handleWindowScroll = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      }
      syncVisualViewport();
    };

    const handleFocusOut = () => {
      scheduleViewportSyncBurst();
    };

    syncVisualViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncVisualViewport);
    vv?.addEventListener('scroll', syncVisualViewport);
    window.addEventListener('resize', syncVisualViewport, { passive: true });
    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    window.addEventListener('focusout', handleFocusOut, { passive: true });
    window.addEventListener('orientationchange', handleOrientationReset, { passive: true });

    return () => {
      clearRecoveryTimers();
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      if (savedWindowScrollY > 0) {
        window.scrollTo({ top: savedWindowScrollY, left: 0, behavior: 'instant' as ScrollBehavior });
      }
      vv?.removeEventListener('resize', syncVisualViewport);
      vv?.removeEventListener('scroll', syncVisualViewport);
      window.removeEventListener('resize', syncVisualViewport);
      window.removeEventListener('scroll', handleWindowScroll);
      window.removeEventListener('focusout', handleFocusOut);
      window.removeEventListener('orientationchange', handleOrientationReset);
    };
  }, [isOpen, syncVisualViewport, scheduleViewportSyncBurst, clearRecoveryTimers]);

  // Security guard: strictly force regular users into 'chats' private 1-on-1 mode
  const effectiveViewMode = isSuperProfile ? chatViewMode : 'chats';
  const isChattingWithSomeone =
    isSuperProfile && effectiveViewMode === 'chats' && Boolean(selectedUserId);
  const showSuperHeader = isSuperProfile && !isChattingWithSomeone;

  const activeTeamMembers = useMemo(
    () =>
      (Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : []).filter(
        (m) => m && m.active !== false && getTeamAdminChatId(m.userId)
      ),
    [ownerConfig.teamMembers]
  );

  const authorizedAdminChatIds = useMemo(
    () => activeTeamMembers.map((m) => getTeamAdminChatId(m.userId)).filter(Boolean),
    [activeTeamMembers]
  );

  // Strict partner inbox list: active Listed Admins from Admin Panel only
  const authorizedUsersList = useMemo(() => {
    const byId = new Map<string, ChatUserProfile>();
    chatUsers
      .filter((u) => isAuthorizedDirectChatUser(u.userId))
      .forEach((u) => {
        byId.set(u.userId, u);
      });

    activeTeamMembers.forEach((m) => {
      const chatId = getTeamAdminChatId(m.userId);
      if (chatId && !byId.has(chatId)) {
        byId.set(chatId, {
          userId: chatId,
          name: m.name || m.userId,
          avatarUrl: '',
          hasSetName: true,
          createdAt: m.createdAt || 1,
          updatedAt: m.createdAt || 1,
        });
      }
    });

    return Array.from(byId.values()).sort((a, b) => {
      const aPinned = a.pinnedByAdmin ? 1 : 0;
      const bPinned = b.pinnedByAdmin ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return (
        (b.lastMessageAt || b.lastSeenAt || b.updatedAt || b.createdAt || 0) -
        (a.lastMessageAt || a.lastSeenAt || a.updatedAt || a.createdAt || 0)
      );
    });
  }, [chatUsers, activeTeamMembers]);

  // Active chat room ID (Owner views selected Listed Admin; verified Listed Admin views their own thread)
  const activeChatId = canUseDirectChat
    ? isSuperProfile
      ? selectedUserId
      : myUserId
    : null;

  // Enable Send Image & Document option for Listed Admin chat rooms
  const isMediaEnabled = useMemo(
    () => isMediaEnabledForUser({ myUserId, activeChatId }),
    [myUserId, activeChatId]
  );

  const selectedChatUser = useMemo(() => {
    if (!isSuperProfile || !selectedUserId) return null;
    return (
      authorizedUsersList.find((u) => u.userId === selectedUserId) ||
      authorizedUsersList[0] ||
      null
    );
  }, [isSuperProfile, selectedUserId, authorizedUsersList]);

  // Peer read watermark: ONLY messages created at or before peerLastReadAt get double tick
  const peerLastReadAt = useMemo(() => {
    if (isSuperProfile) {
      return selectedChatUser?.userLastReadAt || 0;
    }
    return myChatStatus?.adminLastReadAt || 0;
  }, [isSuperProfile, selectedChatUser?.userLastReadAt, myChatStatus?.adminLastReadAt]);

  const onlineCount = useMemo(
    () => authorizedUsersList.filter((u) => Boolean(u.isOnline)).length,
    [authorizedUsersList]
  );

  const totalUnreadForAdmin = useMemo(
    () => authorizedUsersList.reduce((acc, u) => acc + (u.unreadByAdmin || 0), 0),
    [authorizedUsersList]
  );

  // Sync authorized members fresh from Firestore (manual tap only to save Spark quota)
  const handleRefreshUsers = async (showFeedback = false) => {
    if (!isSuperProfile || isRefreshingUsers) return;
    setIsRefreshingUsers(true);
    const fsList = await fetchAllChatUsersFromServer(authorizedAdminChatIds);
    if (onUsersSynced) {
      onUsersSynced(fsList, undefined, true);
    }
    if (showFeedback) {
      setSyncNotice('Firestore admin chats synced');
      setTimeout(() => setSyncNotice(''), 2500);
    }
    setIsRefreshingUsers(false);
  };

  // Rotate directly to the next Listed Admin thread in 1 tap
  const handleRotateChat = useCallback(() => {
    if (!isSuperProfile || authorizedUsersList.length <= 1) return;
    const currentIdx = authorizedUsersList.findIndex(
      (u) => u.userId === (selectedChatUser?.userId || selectedUserId)
    );
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % authorizedUsersList.length : 0;
    const nextPartner = authorizedUsersList[nextIdx];
    if (!nextPartner) return;
    setConfirmDeleteChatId(null);
    setShowThreadTelemetry(false);
    setShowSwitchChatMenu(false);
    setShowThreadMenu(false);
    setShowAttachMenu(false);
    setChatViewMode('chats');
    setSelectedUserId(nextPartner.userId);
    setSyncNotice(`Switched to ${nextPartner.name}`);
    window.setTimeout(() => setSyncNotice(''), 2000);
  }, [isSuperProfile, authorizedUsersList, selectedChatUser?.userId, selectedUserId]);

  useEffect(() => {
    if (isOpen && isSuperProfile) {
      setChatViewMode('chats');
      setSelectedUserId((prev) =>
        prev && authorizedUsersList.some((u) => u.userId === prev) ? prev : null
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isSuperProfile]);

  const handleCopyUserId = (idToCopy: string) => {
    navigator.clipboard?.writeText(idToCopy).then(() => {
      setCopiedId(idToCopy);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleTogglePin = async (u: ChatUserProfile) => {
    if (!isSuperProfile || pinBusyId === u.userId) return;
    setPinBusyId(u.userId);
    const nextPinned = !u.pinnedByAdmin;
    const ok = await togglePinChatUser(u.userId, nextPinned);
    if (ok && onUsersSynced) {
      onUsersSynced([{ ...u, pinnedByAdmin: nextPinned, pinnedAt: nextPinned ? Date.now() : 0 }], undefined, false);
    }
    setPinBusyId(null);
    setSyncNotice(nextPinned ? `Pinned ${u.name}` : `Unpinned ${u.name}`);
    setTimeout(() => setSyncNotice(''), 2000);
  };

  const handleDeleteChat = async (targetId: string) => {
    if (isDeletingChat) return;
    setIsDeletingChat(true);
    // Delete ONLY chat messages and media_chunks; keep the chat intact on Owner page
    const ok = await deleteChatHistory({
      chatId: targetId,
      mode: 'sender_clear',
      ownerToken: isSuperProfile ? superProfileToken : undefined,
    });
    setIsDeletingChat(false);
    setConfirmDeleteChatId(null);
    setShowThreadMenu(false);
    setShowOwnerTopMenu(false);

    if (!ok) {
      setSendError('Could not delete chat messages. Please check your connection.');
      return;
    }

    if (targetId === activeChatId) {
      setMessages([]);
    }
    if (isSuperProfile) {
      const existingPartner = authorizedUsersList.find((u) => u.userId === targetId);
      if (existingPartner && onUsersSynced) {
        onUsersSynced(
          [
            {
              ...existingPartner,
              lastMessageText: '',
              lastMessageAt: 0,
              unreadByAdmin: 0,
              unreadByUser: 0,
              updatedAt: Date.now(),
            },
          ],
          undefined,
          false
        );
      }
      setSyncNotice('Chat messages deleted · Chat kept');
      setTimeout(() => setSyncNotice(''), 2400);
    }
  };

  // Keyboard Escape handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showThreadMenu) {
          setShowThreadMenu(false);
        } else if (showOwnerTopMenu) {
          setShowOwnerTopMenu(false);
        } else if (confirmDeleteChatId) {
          setConfirmDeleteChatId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirmDeleteChatId, showThreadMenu, showOwnerTopMenu, onClose]);

  // Reset transient state when closed
  useEffect(() => {
    if (!isOpen) {
      setSelectedUserId(null);
      setSendError('');
      setShowThreadTelemetry(false);
      setConfirmDeleteChatId(null);
      setStagedMedia(null);
      setStagedPreviewError(false);
      setShowSwitchChatMenu(false);
      setShowOwnerTopMenu(false);
      setShowThreadMenu(false);
      setShowWallpaperModal(false);
    }
  }, [isOpen]);

  useEffect(() => {
    setStagedMedia(null);
    setStagedPreviewError(false);
    setSendError('');
    setConfirmDeleteChatId(null);
    setShowAttachMenu(false);
    setShowSwitchChatMenu(false);
    setShowThreadMenu(false);
    setVisibleMessageLimit(200);
    if (activeChatId) {
      const cached = getCachedChatMessagesSync(activeChatId);
      setMessages(cached);
      setIsLoadingMessages(
        cached.length === 0 && !hasLoadedChatMessagesOnce(activeChatId)
      );
    } else {
      setMessages([]);
      setIsLoadingMessages(false);
    }
  }, [activeChatId]);

  // Active wallpaper resolution:
  // 1) Per-user wallpaper set by Owner on /chat_users/{userId}
  // 2) Global default wallpaper set by Owner on /config/global (ownerConfig.defaultChatWallpaperUrl)
  // 3) Clean default Direct Chat background if neither is set
  const mySyncedWallpaper = useMemo(() => {
    if (myChatStatus?.wallpaperUrl) return myChatStatus.wallpaperUrl;
    const found = chatUsers.find((u) => u.userId === myUserId);
    return found?.wallpaperUrl || '';
  }, [myChatStatus?.wallpaperUrl, chatUsers, myUserId]);

  const activeThreadWallpaper = useMemo(() => {
    const perUserWall = isSuperProfile
      ? selectedChatUser?.wallpaperUrl || ''
      : mySyncedWallpaper;
    const cleanPerUser =
      perUserWall && perUserWall !== 'preset:default' ? perUserWall : '';
    const cleanDefault =
      ownerConfig.defaultChatWallpaperUrl &&
      ownerConfig.defaultChatWallpaperUrl !== 'preset:default'
        ? ownerConfig.defaultChatWallpaperUrl
        : '';
    return cleanPerUser || cleanDefault || '';
  }, [
    isSuperProfile,
    selectedChatUser?.wallpaperUrl,
    mySyncedWallpaper,
    ownerConfig.defaultChatWallpaperUrl,
  ]);

  const activeWallpaperStyle = useMemo(
    () => resolveChatWallpaperStyle(activeThreadWallpaper, isDark),
    [activeThreadWallpaper, isDark]
  );

  const handleApplyUserWallpaper = async (nextWall: string) => {
    if (!isSuperProfile || !selectedChatUser || isSavingWallpaper) return;
    setIsSavingWallpaper(true);
    const cleanWall = nextWall === 'preset:default' ? '' : nextWall.trim();
    const ok = await updateChatUserWallpaper(selectedChatUser.userId, cleanWall, {
      name: selectedChatUser.name,
      avatarUrl: selectedChatUser.avatarUrl,
      createdAt: selectedChatUser.createdAt,
    });
    if (ok && onUsersSynced) {
      onUsersSynced(
        [
          {
            ...selectedChatUser,
            wallpaperUrl: cleanWall,
            updatedAt: Date.now(),
          },
        ],
        undefined,
        false
      );
      setSyncNotice(
        cleanWall
          ? `Wallpaper set for ${selectedChatUser.name}`
          : `${selectedChatUser.name} reset to default wallpaper`
      );
      setTimeout(() => setSyncNotice(''), 2500);
    }
    setIsSavingWallpaper(false);
  };

  const handleApplyGlobalDefaultWallpaper = async (nextWall: string) => {
    if (!isSuperProfile || !onSaveOwnerConfig || isSavingWallpaper) return;
    setIsSavingWallpaper(true);
    const cleanWall = nextWall === 'preset:default' ? '' : nextWall.trim();
    await onSaveOwnerConfig({
      ...ownerConfig,
      defaultChatWallpaperUrl: cleanWall,
    });
    setSyncNotice(
      cleanWall
        ? 'Default wallpaper updated for all users'
        : 'Default wallpaper reset to standard'
    );
    setTimeout(() => setSyncNotice(''), 2500);
    setIsSavingWallpaper(false);
  };

  const handleUploadCustomWallpaper = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetScope: 'user' | 'global'
  ) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setIsSavingWallpaper(true);
    try {
      const compressed = await compressImageFileLightweight(file, {
        maxDimension: 840,
        quality: 0.65,
        maxBytes: 170_000,
      });
      if (compressed) {
        if (targetScope === 'user' && selectedChatUser) {
          await handleApplyUserWallpaper(compressed);
        } else {
          await handleApplyGlobalDefaultWallpaper(compressed);
        }
      }
    } catch {
      setSendError('Could not process wallpaper image.');
    } finally {
      if (inputEl) inputEl.value = '';
      setIsSavingWallpaper(false);
    }
  };

  useEffect(() => {
    setStagedPreviewError(false);
    if (!stagedMedia || stagedMedia.mediaType !== 'image') {
      setStagedImageBlobUrl('');
      return;
    }
    if (isValidImageSrc(stagedMedia.previewDataUrl) || isValidImageSrc(stagedMedia.dataUrl)) {
      setStagedImageBlobUrl('');
      return;
    }
    if (stagedMedia.blob instanceof Blob && stagedMedia.blob.size > 0) {
      const objUrl = URL.createObjectURL(stagedMedia.blob);
      setStagedImageBlobUrl(objUrl);
      return () => {
        URL.revokeObjectURL(objUrl);
      };
    }
    setStagedImageBlobUrl('');
  }, [stagedMedia]);

  const latestMessagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => {
    latestMessagesRef.current = messages;
  }, [messages]);

  // Real-time Firestore listener ONLY for active chat thread & visible-only seen watermark updates
  useEffect(() => {
    if (!isOpen || !activeChatId) {
      return;
    }

    const cached = getCachedChatMessagesSync(activeChatId);
    if (cached.length > 0) {
      setMessages(cached);
      setIsLoadingMessages(false);
    } else if (!hasLoadedChatMessagesOnce(activeChatId)) {
      setIsLoadingMessages(true);
    }

    const peerRole = isSuperProfile ? 'user' : 'admin';
    const readerRole = isSuperProfile ? 'admin' : 'user';

    const markVisibleMessagesRead = (list: ChatMessage[]) => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState !== 'visible'
      ) {
        return;
      }
      if (effectiveViewMode !== 'chats') return;
      let latestPeerAt = 0;
      for (const m of list) {
        if (m.senderRole === peerRole && m.createdAt > latestPeerAt) {
          latestPeerAt = m.createdAt;
        }
      }
      if (latestPeerAt > 0) {
        void markDirectChatAsRead(activeChatId, readerRole, latestPeerAt);
      } else {
        void markDirectChatAsRead(activeChatId, readerRole);
      }
    };

    const unsubscribe = subscribeToChatMessages(
      activeChatId,
      (msgs) => {
        setMessages(msgs);
        setIsLoadingMessages(false);
        markVisibleMessagesRead(msgs);
      },
      () => {
        setIsLoadingMessages(false);
      }
    );

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        markVisibleMessagesRead(latestMessagesRef.current);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    void markDirectChatAsRead(activeChatId, readerRole);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isOpen, activeChatId, isSuperProfile, effectiveViewMode]);

  // Scroll ONLY the internal message container to bottom when new messages arrive or keyboard opens (never pan window!)
  const scrollMessagesToBottom = useCallback(
    (smooth = true) => {
      syncVisualViewport();
      const el = messagesScrollRef.current;
      if (!el) return;
      if (smooth) {
        el.scrollTo({
          top: el.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        el.scrollTop = el.scrollHeight;
      }
    },
    [syncVisualViewport]
  );

  // Stable callback for media attachments: scrolls only if already near bottom without causing re-renders
  const handleMediaLoaded = useCallback(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom <= 160) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : '';

  useEffect(() => {
    if (!isOpen || !activeChatId || effectiveViewMode !== 'chats') return;
    syncVisualViewport();
    const id = requestAnimationFrame(() => {
      scrollMessagesToBottom(false);
    });
    return () => {
      cancelAnimationFrame(id);
    };
  }, [
    messages.length,
    lastMessageId,
    isOpen,
    activeChatId,
    effectiveViewMode,
    viewportMetrics.isKeyboardOpen,
    scrollMessagesToBottom,
    syncVisualViewport,
  ]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const prevHeight = el.style.height;
    el.style.height = 'auto';
    const nextH = inputText ? Math.min(Math.max(el.scrollHeight, 38), 108) : 38;
    const nextHeightStr = `${nextH}px`;
    el.style.height = nextHeightStr;
    if (prevHeight !== nextHeightStr) {
      syncVisualViewport();
    }
  }, [inputText, stagedMedia, isPreparingMedia, syncVisualViewport]);

  useEffect(() => {
    if (!showAttachMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (attachMenuRef.current && target && !attachMenuRef.current.contains(target)) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showAttachMenu]);

  useEffect(() => {
    if (!showSwitchChatMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (switchChatMenuRef.current && target && !switchChatMenuRef.current.contains(target)) {
        setShowSwitchChatMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showSwitchChatMenu]);

  useEffect(() => {
    if (!showOwnerTopMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (ownerTopMenuRef.current && target && !ownerTopMenuRef.current.contains(target)) {
        setShowOwnerTopMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showOwnerTopMenu]);

  useEffect(() => {
    if (!showThreadMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (threadMenuRef.current && target && !threadMenuRef.current.contains(target)) {
        setShowThreadMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showThreadMenu]);

  useEffect(() => {
    if (!isOpen) {
      setShowAttachMenu(false);
      setShowSwitchChatMenu(false);
      setShowOwnerTopMenu(false);
      setShowThreadMenu(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  if (!canUseDirectChat) {
    return (
      <div
        className={`fixed inset-0 z-30 flex flex-col overflow-hidden ${
          isDark ? 'bg-[#060913] text-white' : 'bg-[#F2F5FA] text-gray-900'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Direct Chat Restricted"
      >
        <header
          style={{ paddingTop: topSafePadding }}
          className={`px-3 sm:px-5 pb-3 border-b flex items-center justify-between gap-2 shrink-0 ${
            isDark
              ? 'bg-[#0B1022]/90 border-white/[0.08]'
              : 'bg-white/90 border-gray-200/80'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to StudyVerse"
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isDark
                ? 'bg-white/[0.07] hover:bg-white/[0.13] text-white'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
            }`}
          >
            <ArrowLeft size={19} />
          </button>
          <span className="font-extrabold text-sm tracking-tight">Private Direct Chat</span>
          <div className="w-11" />
        </header>

        <div className="flex-1 flex items-center justify-center p-5">
          <div
            className={`w-full max-w-sm p-6 rounded-3xl border text-center space-y-4 shadow-2xl ${
              isDark
                ? 'bg-[#10172C] border-white/[0.1]'
                : 'bg-white border-gray-200/80'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 text-indigo-400 border border-indigo-400/25 flex items-center justify-center mx-auto">
              <Lock size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-extrabold tracking-tight">
                Access Restricted
              </h2>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Direct Chat is strictly restricted to the Owner Profile and active Listed Admins (one-time verification per device).
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleCopyUserId(myUserId)}
              className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                copiedId === myUserId
                  ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
                  : isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-gray-300'
                  : 'bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-700'
              }`}
            >
              <span>Your ID: {myUserId}</span>
              {copiedId === myUserId ? <Check size={13} /> : <Copy size={13} />}
            </button>

            <div className="space-y-2 pt-1">
              {onOpenTeamChatAuth && (
                <button
                  type="button"
                  onClick={onOpenTeamChatAuth}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-indigo-500/20"
                >
                  <ShieldCheck size={15} />
                  <span>Listed Admin One-Time Verify</span>
                </button>
              )}
              <div className="flex items-center gap-2">
                {onOpenSuperProfile && (
                  <button
                    type="button"
                    onClick={onOpenSuperProfile}
                    className={`flex-1 min-h-[44px] px-4 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
                      isDark
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/30 text-amber-300'
                        : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                    }`}
                  >
                    <ShieldCheck size={15} />
                    <span>Owner Sign In</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className={`flex-1 min-h-[44px] px-4 rounded-2xl text-xs font-bold cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  Go Back
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const hasUserName = Boolean(
    isTeamChatVerified || (effectiveUserName && effectiveUserName.trim().length > 0)
  );

  const handleSelectMediaFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    preferredMediaType?: ChatMediaType
  ) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file || !isMediaEnabled) {
      if (inputEl) inputEl.value = '';
      return;
    }

    const targetChatId = isSuperProfile ? activeChatId : myUserId;
    if (!targetChatId) {
      if (inputEl) inputEl.value = '';
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setSendError('Image or document must be under 8 MB for Firebase sync.');
      if (inputEl) inputEl.value = '';
      return;
    }

    setSendError('');
    setIsPreparingMedia(true);
    try {
      const prepared = await prepareAndStoreChatMedia(file, targetChatId, {
        preferredMediaType,
      });
      setStagedMedia(prepared);
      scheduleViewportSyncBurst();
    } catch (err) {
      console.error('Failed to process selected media:', err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not process image/document. Please try another file.';
      setSendError(msg);
    } finally {
      // Clear file input ONLY after file handle has been read/cloned safely (fixes Android WebView empty read)
      if (inputEl) {
        inputEl.value = '';
      }
      setIsPreparingMedia(false);
    }
  };

  const handleSend = async (e?: React.FormEvent, presetText?: string) => {
    e?.preventDefault();
    if (!activeChatId || isSending || isPreparingMedia) return;

    if (!isSuperProfile && !hasUserName) {
      onOpenNameModal();
      return;
    }

    const cleanText = sanitizeDisplayText(presetText ?? inputText, 10_000);
    const mediaToSend = presetText ? null : stagedMedia;
    if (!cleanText && !mediaToSend) return;

    const targetChatId = isSuperProfile ? activeChatId : myUserId;
    if (!targetChatId) return;

    setSendError('');
    if (!presetText) {
      setInputText('');
    }
    setIsSending(true);
    scheduleViewportSyncBurst();

    if (mediaToSend?.mediaId) {
      const uploadReady = await waitForMediaUploadReady(mediaToSend.mediaId, 30_000);
      if (mediaToSend.fileSize > 420_000 && !uploadReady) {
        setIsSending(false);
        if (!presetText) {
          if (cleanText) setInputText(cleanText);
          setStagedMedia(mediaToSend);
        }
        setSendError(
          isFirestoreWriteQuotaExhausted()
            ? 'Document upload paused: Firebase daily write quota exceeded. Try a smaller file (<=420 KB) or wait for quota reset.'
            : 'Document upload to Firebase did not finish yet. Please check your connection and try again.'
        );
        scheduleViewportSyncBurst();
        return;
      }
    }

    const inlineMediaUrl = mediaToSend
      ? mediaToSend.previewDataUrl ||
        (mediaToSend.dataUrl && mediaToSend.dataUrl.length <= 680_000
          ? mediaToSend.dataUrl
          : undefined)
      : undefined;

    const ok = await sendDirectChatMessage({
      chatId: targetChatId,
      senderRole: isSuperProfile ? 'admin' : 'user',
      senderName: sanitizeDisplayText(
        isSuperProfile ? ownerConfig.name || 'Owner' : effectiveUserName,
        60
      ),
      text: cleanText,
      mediaAttachment: mediaToSend
        ? {
            mediaId: mediaToSend.mediaId,
            mediaType: mediaToSend.mediaType,
            mediaName: mediaToSend.fileName,
            mediaMimeType: mediaToSend.mimeType,
            mediaSize: mediaToSend.fileSize,
            mediaUrl: inlineMediaUrl,
          }
        : undefined,
      userFallbackProfile: isSuperProfile
        ? selectedChatUser
          ? {
              name: selectedChatUser.name,
              avatarUrl: selectedChatUser.avatarUrl,
              createdAt: selectedChatUser.createdAt,
            }
          : undefined
        : {
            name: effectiveUserName.trim(),
            avatarUrl: user.avatarUrl || '',
            createdAt: user.createdAt || Date.now(),
          },
    });

    setIsSending(false);
    if (ok && !presetText) {
      setStagedMedia(null);
    }
    scheduleViewportSyncBurst();
    requestAnimationFrame(() => {
      scrollMessagesToBottom(false);
    });

    if (!ok) {
      setSendError(
        isFirestoreWriteQuotaExhausted()
          ? 'Saved locally — Firebase daily write quota exceeded; will auto-sync when quota resets.'
          : 'Message could not be sent. Please check your connection.'
      );
      if (!presetText) {
        if (cleanText) setInputText(cleanText);
        if (mediaToSend) setStagedMedia(mediaToSend);
      }
    } else if (isFirestoreWriteQuotaExhausted()) {
      setSendError(
        'Saved locally — Firebase daily write quota exceeded; will auto-sync when quota resets.'
      );
    }
  };

  const bgSurface = isDark
    ? 'bg-[#060913] text-white'
    : 'bg-[#F2F5FA] text-gray-900';

  const headerSurface = isDark
    ? isLowEnd
      ? 'bg-[#0B1022] border-white/[0.08]'
      : 'bg-[#0B1022]/90 border-white/[0.08] backdrop-blur-xl'
    : isLowEnd
    ? 'bg-white border-gray-200/80'
    : 'bg-white/90 border-gray-200/80 backdrop-blur-xl';

  const cardBg = isDark
    ? 'bg-[#10172C] border-white/[0.09]'
    : 'bg-white border-gray-200/80';

  const renderSuperHeader = () => (
    <header
      style={{ paddingTop: topSafePadding }}
      className={`px-3 sm:px-5 pb-3 border-b flex items-center justify-between gap-2 shrink-0 z-20 ${headerSurface}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (effectiveViewMode === 'console') {
              setChatViewMode('chats');
            } else {
              onClose();
            }
          }}
          aria-label={effectiveViewMode === 'console' ? 'Back to Chats' : 'Back to StudyVerse'}
          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            isDark
              ? 'bg-white/[0.07] hover:bg-white/[0.13] text-white'
              : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
          }`}
        >
          <ArrowLeft size={19} />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="font-extrabold text-sm sm:text-base tracking-tight truncate">
              {effectiveViewMode === 'console' ? 'Super Console' : 'Direct Chat'}
            </h1>
            <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
          </div>
          <p
            className={`text-[11px] truncate tabular-nums ${
              syncNotice
                ? 'text-emerald-400 font-semibold'
                : isDark
                ? 'text-gray-400'
                : 'text-gray-500'
            }`}
          >
            {syncNotice
              ? syncNotice
              : `${authorizedUsersList.length} Chat${authorizedUsersList.length === 1 ? '' : 's'} · ${onlineCount} Online${
                  totalUnreadForAdmin > 0 ? ` · ${totalUnreadForAdmin} unread` : ''
                }`}
          </p>
        </div>
      </div>

      {/* Minimal 3-Dot Menu at the end of Owner Top Bar */}
      <div ref={ownerTopMenuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setShowOwnerTopMenu((prev) => !prev)}
          title="Owner chat menu"
          aria-label="Owner chat menu"
          aria-expanded={showOwnerTopMenu}
          className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
            showOwnerTopMenu
              ? 'bg-indigo-600 text-white'
              : isDark
              ? 'bg-white/[0.07] hover:bg-white/[0.13] text-gray-100'
              : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
          }`}
        >
          <MoreVertical size={18} />
          {totalUnreadForAdmin > 0 && !showOwnerTopMenu && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#0B1022]" />
          )}
        </button>

        {showOwnerTopMenu && (
          <div
            className={`absolute right-0 top-[calc(100%+8px)] w-60 rounded-2xl border p-1.5 shadow-2xl z-40 ${
              isDark
                ? 'bg-[#0F172F]/98 border-white/15 text-white shadow-[0_20px_48px_rgba(0,0,0,0.72)]'
                : 'bg-white/98 border-gray-200 text-gray-900 shadow-[0_18px_40px_rgba(15,23,42,0.18)]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setShowOwnerTopMenu(false);
                setChatViewMode('chats');
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
                effectiveViewMode === 'chats'
                  ? isDark
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'bg-indigo-50 text-indigo-700'
                  : isDark
                  ? 'hover:bg-white/[0.07]'
                  : 'hover:bg-gray-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageCircle size={15} />
                <span>Chats Inbox</span>
              </span>
              <span className="flex items-center gap-1.5">
                {totalUnreadForAdmin > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                    {totalUnreadForAdmin}
                  </span>
                )}
                {effectiveViewMode === 'chats' && <Check size={14} />}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowOwnerTopMenu(false);
                setChatViewMode('console');
                setSelectedUserId(null);
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
                effectiveViewMode === 'console'
                  ? isDark
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-emerald-50 text-emerald-700'
                  : isDark
                  ? 'hover:bg-white/[0.07]'
                  : 'hover:bg-gray-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Activity size={15} />
                <span>Super Console</span>
              </span>
              {effectiveViewMode === 'console' && <Check size={14} />}
            </button>

            <div className={`my-1 border-t ${isDark ? 'border-white/10' : 'border-gray-200/80'}`} />

            <button
              type="button"
              onClick={() => {
                setShowOwnerTopMenu(false);
                setWallpaperUrlDraft('');
                setShowWallpaperModal(true);
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-bold cursor-pointer transition-colors ${
                isDark ? 'hover:bg-white/[0.07]' : 'hover:bg-gray-100'
              }`}
            >
              <Palette size={15} className="text-indigo-400" />
              <span>Default Chat Wallpaper</span>
            </button>

            <button
              type="button"
              disabled={isRefreshingUsers}
              onClick={() => {
                setShowOwnerTopMenu(false);
                void handleRefreshUsers(true);
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                isDark ? 'hover:bg-white/[0.07]' : 'hover:bg-gray-100'
              }`}
            >
              <RefreshCw size={15} className={`text-emerald-400 ${isRefreshingUsers ? 'animate-spin' : ''}`} />
              <span>{isRefreshingUsers ? 'Syncing Chats...' : 'Sync Firestore Chats'}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );

  const renderSuperConsoleView = () => {
    const onlinePartnerCount = authorizedUsersList.filter((u) => u.isOnline).length;

    return (
      <div
        className="flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-6"
        style={{ paddingBottom: `calc(${bottomSafeOffset} + 24px)` }}
      >
        <div className="max-w-3xl mx-auto space-y-5">
          {/* Private Firestore Access Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className={`p-4 rounded-2xl border ${cardBg}`}>
              <p className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                Access Scope
              </p>
              <p className="text-sm font-extrabold mt-1.5 text-indigo-400 truncate">
                Private Firestore
              </p>
              <p className={`text-[11px] mt-0.5 truncate ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
                {activeTeamMembers.length} Listed Admin{activeTeamMembers.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className={`p-4 rounded-2xl border ${cardBg}`}>
              <p className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                Active Partners
              </p>
              <div className="flex items-center gap-2 mt-1.5">
                {onlinePartnerCount > 0 && <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />}
                <p
                  className={`text-sm font-extrabold ${
                    onlinePartnerCount > 0 ? 'text-emerald-400' : isDark ? 'text-gray-300' : 'text-gray-700'
                  }`}
                >
                  {onlinePartnerCount} Online
                </p>
              </div>
              <p className={`text-[11px] mt-0.5 truncate ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
                {authorizedUsersList.length} authorized chat room{authorizedUsersList.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className={`col-span-2 sm:col-span-1 p-4 rounded-2xl border ${cardBg}`}>
              <p className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                Attachments Allowed
              </p>
              <p className="text-sm font-extrabold mt-1.5 text-cyan-400">
                Images &amp; Docs
              </p>
              <p className={`text-[11px] mt-0.5 ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
                Max 8 MB per file
              </p>
            </div>
          </div>

          {/* Authorized Listed Admin Cards */}
          <div className="space-y-4">
            {authorizedUsersList.length === 0 && (
              <div className={`p-6 rounded-2xl border text-center space-y-1.5 ${cardBg}`}>
                <p className="text-sm font-extrabold">No Active Listed Admins</p>
                <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  Add Listed Admins in Admin Panel → Team so they can verify once and chat 1-on-1 with you here.
                </p>
              </div>
            )}
            {authorizedUsersList.map((partner) => {
              const isSelfDevice = partner.userId === myUserId;
              const isListedAdmin = isTeamAdminChatId(partner.userId);

              return (
                <div key={partner.userId} className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardBg}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <ImageWithFallback
                          src={partner.avatarUrl}
                          alt={partner.name}
                          fallbackText={partner.name}
                          className="w-12 h-12 rounded-full object-cover border border-indigo-400/35"
                          containerClassName="w-12 h-12 rounded-full"
                        />
                        {partner.isOnline && (
                          <span
                            title="Online on site"
                            className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#060913]"
                          />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm truncate">
                            {partner.name}
                            {isSelfDevice ? ' (You)' : ''}
                          </span>
                          {isListedAdmin && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 shrink-0">
                              ADMIN
                            </span>
                          )}
                          {partner.pinnedByAdmin && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-400">
                              <Pin size={10} /> Pinned
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-bold ${
                              partner.isOnline ? 'text-emerald-400' : isDark ? 'text-gray-400' : 'text-gray-500'
                            }`}
                          >
                            {partner.isOnline
                              ? '· Online'
                              : partner.lastLeftAt || partner.lastSeenAt
                              ? `· Last seen ${formatDateTimeCompact(partner.lastLeftAt || partner.lastSeenAt || partner.updatedAt)}`
                              : '· Ready'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleCopyUserId(partner.userId)}
                            className={`inline-flex items-center gap-1 text-[11px] font-mono cursor-pointer ${
                              copiedId === partner.userId
                                ? 'text-emerald-400 font-bold'
                                : isDark
                                ? 'text-indigo-300/90 hover:text-indigo-200'
                                : 'text-indigo-700 hover:text-indigo-800'
                            }`}
                          >
                            <span>ID: {partner.userId}</span>
                            {copiedId === partner.userId ? <Check size={11} /> : <Copy size={11} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(partner)}
                        disabled={pinBusyId === partner.userId}
                        title={partner.pinnedByAdmin ? 'Unpin chat' : 'Pin chat'}
                        aria-label={partner.pinnedByAdmin ? 'Unpin chat' : 'Pin chat'}
                        className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                          partner.pinnedByAdmin
                            ? 'bg-amber-500/15 border-amber-400/35 text-amber-400'
                            : isDark
                            ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-gray-300'
                            : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
                        }`}
                      >
                        {partner.pinnedByAdmin ? <PinOff size={14} /> : <Pin size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChatId(partner.userId)}
                        title="Delete chat messages only"
                        aria-label="Delete chat messages only"
                        className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                          isDark
                            ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20 text-rose-300'
                            : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                        }`}
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserId(partner.userId);
                          setChatViewMode('chats');
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <MessageCircle size={14} />
                        <span>Open Chat</span>
                      </button>
                    </div>
                  </div>

                  {confirmDeleteChatId === partner.userId && (
                    <div
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                        isDark
                          ? 'bg-rose-950/50 border-rose-500/30 text-rose-200'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      <span className="font-semibold truncate">Delete messages only? (Chat stays)</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isDeletingChat}
                          onClick={() => handleDeleteChat(partner.userId)}
                          className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                        >
                          {isDeletingChat ? 'Deleting...' : 'Delete Messages'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteChatId(null)}
                          className={`min-h-[34px] px-2.5 rounded-lg font-semibold cursor-pointer ${
                            isDark ? 'bg-white/10 text-gray-200' : 'bg-white border border-gray-200 text-gray-700'
                          }`}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Telemetry Breakdown */}
                  <div
                    className={`grid grid-cols-2 gap-x-4 gap-y-2 pt-3 border-t text-[11.5px] ${
                      isDark ? 'border-white/[0.07]' : 'border-gray-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className={`block text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                        Arrived
                      </span>
                      <span className="font-semibold tabular-nums truncate block">
                        {formatDateTimeCompact(partner.lastSeenAt || partner.createdAt)}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className={`block text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                        Last Left
                      </span>
                      <span className="font-semibold tabular-nums truncate block">
                        {partner.isOnline ? 'Currently active' : formatDateTimeCompact(partner.lastLeftAt || partner.updatedAt)}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className={`block text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                        Visits · Time Spent
                      </span>
                      <span className="font-semibold tabular-nums truncate block">
                        {partner.visitCount || 1} visit{(partner.visitCount || 1) === 1 ? '' : 's'} · {formatDurationSec(partner.totalTimeSpentSec)}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className={`block text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                        Device · Screen
                      </span>
                      <span className="font-semibold truncate block">
                        {partner.deviceLabel || 'Unknown'} · {partner.screenSize || '—'}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className={`block text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                        Timezone
                      </span>
                      <span className="font-semibold truncate block">{partner.timezone || '—'}</span>
                    </div>

                    <div className="min-w-0">
                      <span className={`block text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                        Last Action
                      </span>
                      <span className="font-semibold truncate block">
                        {partner.lastAction || 'Ready'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderUserInboxPane = () => {
    return (
      <div
        className={`flex flex-col h-full ${
          selectedUserId ? 'hidden md:flex' : 'flex'
        } md:w-[340px] md:shrink-0 md:border-r ${
          isDark ? 'border-white/[0.08] bg-[#090E1D]' : 'border-gray-200 bg-white'
        }`}
      >
        {/* Desktop sidebar mini-bar */}
        {!showSuperHeader && (
          <div
            style={{ paddingTop: topSafePadding }}
            className={`hidden md:flex items-center justify-between px-3.5 pb-3 border-b shrink-0 ${
              isDark ? 'border-white/[0.08]' : 'border-gray-200/80'
            }`}
          >
            <span className="font-extrabold text-sm tracking-tight flex items-center gap-1.5">
              <Lock size={13} className="text-indigo-400" />
              <span>Private Firestore</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedUserId(null);
                setChatViewMode('console');
              }}
              className={`min-h-[36px] px-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.12] text-emerald-300'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
              }`}
            >
              <Activity size={13} />
              <span>Status</span>
            </button>
          </div>
        )}

        {/* Authorized Chats Banner */}
        <div className="p-3 border-b border-black/5 dark:border-white/[0.07] shrink-0">
          <div
            className={`p-3 rounded-2xl border space-y-1.5 ${
              isDark
                ? 'bg-indigo-500/10 border-indigo-400/20 text-indigo-100'
                : 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                <ShieldCheck size={13} />
                <span>Private Firestore Chat</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 tabular-nums">
                {authorizedUsersList.length} thread{authorizedUsersList.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className={`text-[11px] leading-snug ${isDark ? 'text-gray-300/85' : 'text-gray-600'}`}>
              Verified Listed Admins only · Images &amp; Docs up to 8 MB.
            </p>
          </div>
        </div>

        {/* Authorized Listed Admins List */}
        <div
          className="flex-1 overflow-y-auto overscroll-y-contain"
          style={{ paddingBottom: bottomSafeOffset }}
        >

          {authorizedUsersList.length === 0 && (
            <div className="p-6 text-center space-y-2">
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center mx-auto ${cardBg}`}
              >
                <ShieldCheck size={20} className="text-indigo-400" />
              </div>
              <p className="text-xs font-extrabold">No Listed Admins Yet</p>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                Add active Listed Admins in Admin Panel → Team. Each admin verifies once to chat directly with you.
              </p>
            </div>
          )}

          {authorizedUsersList.map((partner) => {
            const isSelected = partner.userId === selectedUserId;
            const unread = partner.unreadByAdmin || 0;
            const isSelfDevice = partner.userId === myUserId;
            const isConfirming = confirmDeleteChatId === partner.userId;
            const isListedAdmin = isTeamAdminChatId(partner.userId);

            return (
              <div
                key={partner.userId}
                className={`transition-colors border-b border-black/5 dark:border-white/[0.06] ${
                  isSelected
                    ? isDark
                      ? 'bg-indigo-600/20'
                      : 'bg-indigo-50'
                    : isDark
                    ? 'hover:bg-white/[0.04]'
                    : 'hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-2 px-3 sm:px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteChatId(null);
                      setSelectedUserId(partner.userId);
                    }}
                    className="flex-1 min-w-0 min-h-[52px] flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <ImageWithFallback
                        src={partner.avatarUrl}
                        alt={partner.name}
                        fallbackText={partner.name}
                        className="w-11 h-11 rounded-full object-cover border border-indigo-400/40"
                        containerClassName="w-11 h-11 rounded-full"
                      />
                      {partner.isOnline && (
                        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#090E1D]" />
                      )}
                      {unread > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500 text-white text-[10px] font-black flex items-center justify-center shadow tabular-nums">
                          {unread}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm truncate flex items-center gap-1.5">
                          {partner.pinnedByAdmin && (
                            <Pin size={12} className="text-amber-400 shrink-0" />
                          )}
                          <span className="truncate">{partner.name}</span>
                          {isListedAdmin && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 shrink-0">
                              ADMIN
                            </span>
                          )}
                          {isSelfDevice && (
                            <span className="text-[10px] font-semibold opacity-60 shrink-0">
                              (You)
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[10.5px] shrink-0 tabular-nums ${
                            partner.isOnline
                              ? 'text-emerald-400 font-bold'
                              : unread > 0
                              ? 'text-indigo-400 font-bold'
                              : isDark
                              ? 'text-gray-500'
                              : 'text-gray-400'
                          }`}
                        >
                          {partner.isOnline
                            ? 'Online'
                            : formatTimeShort(
                                partner.lastMessageAt ||
                                  partner.lastLeftAt ||
                                  partner.updatedAt ||
                                  partner.createdAt
                              )}
                        </span>
                      </div>

                      <p
                        className={`text-[11px] font-mono truncate mt-0.5 ${
                          isDark ? 'text-indigo-300/80' : 'text-indigo-600/85'
                        }`}
                      >
                        {partner.userId}
                      </p>

                      <p
                        className={`text-xs truncate mt-0.5 ${
                          unread > 0
                            ? isDark
                              ? 'text-white font-semibold'
                              : 'text-gray-900 font-semibold'
                            : isDark
                            ? 'text-gray-400'
                            : 'text-gray-500'
                        }`}
                      >
                        {partner.lastMessageText
                          ? `${partner.lastMessageSenderRole === 'admin' ? 'You: ' : ''}${
                              partner.lastMessageText
                            }`
                          : 'Tap to open private 1-on-1 chat'}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(partner)}
                      disabled={pinBusyId === partner.userId}
                      title={partner.pinnedByAdmin ? 'Unpin chat' : 'Pin chat'}
                      aria-label={partner.pinnedByAdmin ? 'Unpin chat' : 'Pin chat'}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        partner.pinnedByAdmin
                          ? 'bg-amber-500/15 text-amber-400'
                          : isDark
                          ? 'hover:bg-white/10 text-gray-400 hover:text-amber-300'
                          : 'hover:bg-gray-200 text-gray-500 hover:text-amber-600'
                      }`}
                    >
                      {partner.pinnedByAdmin ? <PinOff size={14} /> : <Pin size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteChatId(isConfirming ? null : partner.userId)
                      }
                      title="Delete chat messages only"
                      aria-label="Delete chat messages only"
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        isConfirming
                          ? 'bg-rose-600 text-white'
                          : isDark
                          ? 'hover:bg-rose-500/20 text-gray-400 hover:text-rose-300'
                          : 'hover:bg-rose-100 text-gray-500 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {isConfirming && (
                  <div
                    className={`mx-3 mb-3 px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                      isDark
                        ? 'bg-rose-950/55 border-rose-500/30 text-rose-200'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    <span className="font-semibold truncate">Delete messages only? (Chat stays)</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isDeletingChat}
                        onClick={() => handleDeleteChat(partner.userId)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {isDeletingChat ? '...' : 'Delete Messages'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChatId(null)}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          isDark ? 'bg-white/10 text-gray-200' : 'bg-white border border-gray-200 text-gray-700'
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
      </div>
    );
  };

  const renderChatThreadPane = () => {
    // Desktop fallback when viewing Super Console or unselected
    if (isSuperProfile && !selectedChatUser) {
      return (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div
            className={`w-16 h-16 rounded-3xl flex items-center justify-center mb-4 border ${cardBg}`}
          >
            <MessageCircle size={28} className="text-indigo-400" />
          </div>
          <h2 className="text-base font-extrabold">Private 1-on-1 Firebase Chat</h2>
          <p
            className={`text-xs max-w-xs mt-1.5 leading-relaxed ${
              isDark ? 'text-gray-400' : 'text-gray-500'
            }`}
          >
            {authorizedUsersList.length > 0
              ? 'Select a verified Listed Admin on the left to send text, images, and documents (up to 8 MB).'
              : 'Add active Listed Admins in Admin Panel → Team to open private 1-on-1 Firestore chats.'}
          </p>
        </div>
      );
    }

    const peerName = isSuperProfile
      ? selectedChatUser?.name || 'Listed Admin'
      : ownerConfig.name || 'Owner';
    const peerAvatar = isSuperProfile
      ? selectedChatUser?.avatarUrl || ''
      : ownerConfig.avatarUrl || '';
    const peerSub = syncNotice
      ? syncNotice
      : isSuperProfile
      ? selectedChatUser?.isOnline
        ? `Online · ${selectedChatUser.deviceLabel || 'Active'} · ${selectedChatUser.visitCount || 1} visits`
        : selectedChatUser?.lastLeftAt || selectedChatUser?.updatedAt
        ? `Last seen ${formatDateTimeCompact(
            selectedChatUser?.lastLeftAt || selectedChatUser?.updatedAt
          )}`
        : `Private 1-on-1 · ${selectedChatUser?.userId || 'Admin'}`
      : ownerConfig.title || 'Owner · Private 1-on-1 Chat';

    const activePartnerIdx = isSuperProfile && selectedChatUser
      ? authorizedUsersList.findIndex((u) => u.userId === selectedChatUser.userId)
      : -1;

    return (
      <div
        className={`relative flex-1 flex flex-col h-full min-w-0 overflow-hidden ${
          isSuperProfile && !selectedUserId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Thread Top Bar (minimal on Owner side with 3-dot menu at the right end) */}
        <div
          style={!showSuperHeader ? { paddingTop: topSafePadding } : undefined}
          className={`px-3 sm:px-5 pb-3 ${showSuperHeader ? 'pt-3' : ''} border-b flex items-center justify-between gap-2 shrink-0 z-20 ${headerSurface}`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setShowThreadTelemetry(false);
                setShowSwitchChatMenu(false);
                setShowThreadMenu(false);
                if (isSuperProfile) {
                  setSelectedUserId(null);
                } else {
                  onClose();
                }
              }}
              aria-label={isSuperProfile ? 'Back to Listed Admins' : 'Back to StudyVerse'}
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
              }`}
            >
              <ArrowLeft size={19} />
            </button>

            <div className="relative shrink-0">
              <ImageWithFallback
                src={peerAvatar}
                alt={peerName}
                fallbackText={peerName}
                className="w-10 h-10 rounded-full object-cover border border-indigo-400/50 shrink-0 shadow-sm"
                containerClassName="w-10 h-10 rounded-full shrink-0"
              />
              {isSuperProfile && selectedChatUser?.isOnline && (
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0B1022]" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-extrabold text-sm sm:text-[15px] tracking-tight truncate">
                  {peerName}
                </h2>
                {!isSuperProfile && (
                  <ShieldCheck size={14} className="text-indigo-400 shrink-0" />
                )}
                {isSuperProfile && selectedChatUser?.pinnedByAdmin && (
                  <Pin size={12} className="text-amber-400 shrink-0" />
                )}
              </div>
              <p
                className={`text-[11px] truncate tabular-nums ${
                  syncNotice
                    ? 'text-indigo-400 font-bold'
                    : isDark
                    ? 'text-gray-400'
                    : 'text-gray-500'
                }`}
              >
                {peerSub}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isSuperProfile && selectedChatUser ? (
              <div ref={threadMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowThreadMenu((prev) => !prev)}
                  title="Chat options"
                  aria-label="Chat options"
                  aria-expanded={showThreadMenu}
                  className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
                    showThreadMenu
                      ? 'bg-indigo-600 text-white'
                      : isDark
                      ? 'bg-white/[0.08] hover:bg-white/[0.14] text-gray-100'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <MoreVertical size={18} />
                  {authorizedUsersList.some(
                    (p) => p.userId !== selectedChatUser.userId && (p.unreadByAdmin || 0) > 0
                  ) &&
                    !showThreadMenu && (
                      <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-indigo-400 ring-2 ring-[#0B1022]" />
                    )}
                </button>

                {showThreadMenu && (
                  <div
                    className={`absolute right-0 top-[calc(100%+8px)] w-64 max-h-[75dvh] overflow-y-auto rounded-2xl border p-1.5 shadow-2xl z-40 ${
                      isDark
                        ? 'bg-[#0F172F]/98 border-white/15 text-white shadow-[0_20px_48px_rgba(0,0,0,0.75)]'
                        : 'bg-white/98 border-gray-200 text-gray-900 shadow-[0_18px_40px_rgba(15,23,42,0.18)]'
                    }`}
                  >
                    {/* Switch / Rotate Listed Admin Section */}
                    {authorizedUsersList.length > 0 && (
                      <div className="pb-1">
                        <div className="px-2.5 py-1 flex items-center justify-between">
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider ${
                              isDark ? 'text-indigo-300/80' : 'text-indigo-600'
                            }`}
                          >
                            Switch Admin ({activePartnerIdx >= 0 ? activePartnerIdx + 1 : 1}/
                            {authorizedUsersList.length})
                          </span>
                          {authorizedUsersList.length > 1 && (
                            <button
                              type="button"
                              onClick={handleRotateChat}
                              className={`text-[10.5px] font-bold flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer ${
                                isDark
                                  ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300'
                                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                              }`}
                            >
                              <RotateCw size={11} />
                              <span>Next</span>
                            </button>
                          )}
                        </div>
                        <div className="max-h-40 overflow-y-auto space-y-0.5 mt-0.5">
                          {authorizedUsersList.map((partner) => {
                            const isCurrent = partner.userId === selectedChatUser.userId;
                            return (
                              <button
                                key={partner.userId}
                                type="button"
                                onClick={() => {
                                  setShowThreadMenu(false);
                                  if (!isCurrent) {
                                    setConfirmDeleteChatId(null);
                                    setShowThreadTelemetry(false);
                                    setChatViewMode('chats');
                                    setSelectedUserId(partner.userId);
                                    setSyncNotice(`Switched to ${partner.name}`);
                                    window.setTimeout(() => setSyncNotice(''), 2000);
                                  }
                                }}
                                className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                  isCurrent
                                    ? isDark
                                      ? 'bg-indigo-600/30 border border-indigo-400/40'
                                      : 'bg-indigo-50 border border-indigo-200'
                                    : isDark
                                    ? 'hover:bg-white/[0.07]'
                                    : 'hover:bg-gray-100'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="relative shrink-0">
                                    <ImageWithFallback
                                      src={partner.avatarUrl}
                                      alt={partner.name}
                                      fallbackText={partner.name}
                                      className="w-6 h-6 rounded-full object-cover"
                                      containerClassName="w-6 h-6 rounded-full"
                                    />
                                    {partner.isOnline && (
                                      <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-[#0F172F]" />
                                    )}
                                  </div>
                                  <span className="text-xs font-bold truncate">{partner.name}</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {(partner.unreadByAdmin || 0) > 0 && !isCurrent && (
                                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                                      {partner.unreadByAdmin}
                                    </span>
                                  )}
                                  {isCurrent && <Check size={13} className="text-indigo-400" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        <div
                          className={`my-1.5 border-t ${
                            isDark ? 'border-white/10' : 'border-gray-200/80'
                          }`}
                        />
                      </div>
                    )}

                    {/* Thread Actions */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowThreadMenu(false);
                        setShowThreadTelemetry((prev) => !prev);
                      }}
                      className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
                        showThreadTelemetry
                          ? isDark
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-50 text-emerald-700'
                          : isDark
                          ? 'hover:bg-white/[0.07]'
                          : 'hover:bg-gray-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Activity size={14} className="text-emerald-400" />
                        <span>Site Data</span>
                      </span>
                      <span className="text-[10px] opacity-75">
                        {showThreadTelemetry ? 'Hide' : 'Show'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowThreadMenu(false);
                        setWallpaperUrlDraft('');
                        setShowWallpaperModal(true);
                      }}
                      className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
                        isDark ? 'hover:bg-white/[0.07]' : 'hover:bg-gray-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Palette size={14} className="text-indigo-400" />
                        <span>Chat Wallpaper</span>
                      </span>
                      {selectedChatUser.wallpaperUrl && (
                        <span className="text-[10px] text-purple-400 font-semibold">Custom</span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={pinBusyId === selectedChatUser.userId}
                      onClick={() => {
                        setShowThreadMenu(false);
                        void handleTogglePin(selectedChatUser);
                      }}
                      className={`w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                        isDark ? 'hover:bg-white/[0.07]' : 'hover:bg-gray-100'
                      }`}
                    >
                      {selectedChatUser.pinnedByAdmin ? (
                        <>
                          <PinOff size={14} className="text-amber-400" />
                          <span>Unpin Chat</span>
                        </>
                      ) : (
                        <>
                          <Pin size={14} className="text-amber-400" />
                          <span>Pin Chat</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleCopyUserId(selectedChatUser.userId);
                        setShowThreadMenu(false);
                      }}
                      className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
                        isDark ? 'hover:bg-white/[0.07]' : 'hover:bg-gray-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {copiedId === selectedChatUser.userId ? (
                          <Check size={14} className="text-emerald-400 shrink-0" />
                        ) : (
                          <Copy size={14} className="text-gray-400 shrink-0" />
                        )}
                        <span className="truncate">
                          {copiedId === selectedChatUser.userId
                            ? 'Copied Chat ID'
                            : 'Copy Chat ID'}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono opacity-60 max-w-[78px] truncate">
                        {selectedChatUser.userId}
                      </span>
                    </button>

                    <div
                      className={`my-1.5 border-t ${
                        isDark ? 'border-white/10' : 'border-gray-200/80'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => {
                        setShowThreadMenu(false);
                        setConfirmDeleteChatId(selectedChatUser.userId);
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-left text-xs font-bold cursor-pointer transition-colors ${
                        isDark
                          ? 'text-rose-300 hover:bg-rose-500/15'
                          : 'text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      <Trash2 size={14} className="shrink-0" />
                      <div className="min-w-0">
                        <span className="block leading-tight">Delete Chat Messages</span>
                        <span className="block text-[10px] font-medium opacity-75">
                          Clears messages only · keeps chat
                        </span>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                {isTeamChatVerified && onOpenTeamChatAuth && (
                  <button
                    type="button"
                    onClick={onOpenTeamChatAuth}
                    title="Switch Listed Admin chat"
                    aria-label="Switch Listed Admin chat"
                    className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-300'
                        : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                    }`}
                  >
                    <RotateCw size={13} />
                    <span>Switch</span>
                  </button>
                )}
                {/* Sender ONLY gets Delete Chat (no pin option) */}
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteChatId(confirmDeleteChatId === myUserId ? null : myUserId)
                    }
                    title="Delete chat messages"
                    aria-label="Delete chat messages"
                    className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      confirmDeleteChatId === myUserId
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : isDark
                        ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/25 text-rose-300'
                        : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                    }`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
                {!isTeamChatVerified && (
                  <button
                    type="button"
                    onClick={onOpenNameModal}
                    title="Edit your display name"
                    className={`min-h-[40px] px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-white/[0.06] hover:bg-white/[0.11] border-white/10 text-gray-200'
                        : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
                    }`}
                  >
                    <span className="max-w-[76px] truncate">
                      {effectiveUserName ? effectiveUserName : 'Set Name'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyUserId(myUserId)}
                  title="Tap to copy your Chat User ID to share with Owner"
                  className={`min-h-[40px] flex items-center gap-1.5 text-[10.5px] font-mono font-bold px-2.5 rounded-xl border shrink-0 cursor-pointer transition-colors ${
                    copiedId === myUserId
                      ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                      : isDark
                      ? 'bg-white/[0.06] hover:bg-white/[0.11] border-white/10 text-gray-300'
                      : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
                  }`}
                >
                  <Lock size={11} className="text-indigo-400 shrink-0" />
                  <span className="hidden sm:inline max-w-[120px] truncate">
                    {copiedId === myUserId ? 'Copied!' : `ID: ${myUserId}`}
                  </span>
                  {copiedId === myUserId ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Inline Two-Step Delete Chat Messages Confirmation Bar */}
        {activeChatId && confirmDeleteChatId === activeChatId && (
          <div
            className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 text-xs shrink-0 ${
              isDark
                ? 'bg-rose-950/60 border-rose-500/30 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span className="font-semibold">
              {isSuperProfile
                ? `Delete all messages with ${peerName}? (Chat stays in your list)`
                : 'Clear all messages in this chat?'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isDeletingChat}
                onClick={() => handleDeleteChat(activeChatId)}
                className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                {isDeletingChat ? 'Deleting...' : 'Delete Messages'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteChatId(null)}
                className={`min-h-[36px] px-3 rounded-xl font-semibold cursor-pointer ${
                  isDark ? 'bg-white/10 text-gray-200' : 'bg-white border border-gray-200 text-gray-700'
                }`}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Owner-Only Collapsible Site Telemetry Strip (stays static without bouncing when keyboard opens) */}
        {isSuperProfile &&
          selectedChatUser &&
          showThreadTelemetry && (
          <div
            className={`px-4 py-3 border-b grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] shrink-0 ${
              isDark
                ? 'bg-[#0C1429]/95 border-white/[0.08]'
                : 'bg-indigo-50/60 border-indigo-100'
            }`}
          >
            <div>
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                <Clock size={11} /> Arrived / Left
              </span>
              <span className="font-semibold block mt-0.5 tabular-nums">
                {formatDateTimeCompact(selectedChatUser.lastSeenAt || selectedChatUser.createdAt)}
                {' · '}
                {selectedChatUser.isOnline
                  ? 'Active now'
                  : formatDateTimeCompact(selectedChatUser.lastLeftAt)}
              </span>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                <Activity size={11} /> Visits &amp; Duration
              </span>
              <span className="font-semibold block mt-0.5 tabular-nums">
                {selectedChatUser.visitCount || 1} visits · {formatDurationSec(selectedChatUser.totalTimeSpentSec)} (last {formatDurationSec(selectedChatUser.lastSessionDurationSec)})
              </span>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                <MonitorSmartphone size={11} /> Device &amp; Screen
              </span>
              <span className="font-semibold block mt-0.5 truncate">
                {selectedChatUser.deviceLabel || 'Unknown'} · {selectedChatUser.screenSize || '—'}
              </span>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                <Globe size={11} /> Timezone &amp; Action
              </span>
              <span className="font-semibold block mt-0.5 truncate">
                {selectedChatUser.timezone || '—'} · {selectedChatUser.lastAction || 'Entered Site'}
              </span>
            </div>
          </div>
        )}

        {/* Messages Scroll Area (renders Owner-assigned user wallpaper or default wallpaper with zero GPU blur) */}
        <div
          ref={messagesScrollRef}
          onClick={() => {
            if (document.activeElement === inputRef.current) {
              inputRef.current?.blur();
              scheduleViewportSyncBurst();
            }
          }}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            setShowScrollBottom(distanceFromBottom > 140);
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3.5 sm:px-6 pt-4 transition-colors duration-200"
          style={{
            WebkitOverflowScrolling: 'touch',
            paddingBottom: `${viewportMetrics.messagesBottomPaddingPx}px`,
            ...(activeWallpaperStyle || {}),
          }}
        >
          <div className="max-w-3xl mx-auto">
            {/* User Needs Profile Setup Prompt */}
            {!isSuperProfile && !hasUserName && (
              <div
                className={`max-w-md mx-auto my-4 p-5 rounded-3xl border text-center space-y-3 ${cardBg}`}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mx-auto">
                  <UserPlus size={22} />
                </div>
                <h3 className="text-sm font-extrabold">Enter your name to start chatting</h3>
                <p
                  className={`text-xs leading-relaxed ${
                    isDark ? 'text-gray-400' : 'text-gray-500'
                  }`}
                >
                  Add your display name so {ownerConfig.name || 'the Owner'} can see your profile and reply directly to you.
                </p>
                <button
                  type="button"
                  onClick={onOpenNameModal}
                  className="min-h-[44px] px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Set My Name
                </button>
              </div>
            )}

            {/* Fast First-Time Thread Loading State */}
            {isLoadingMessages && messages.length === 0 && (isSuperProfile || hasUserName) && (
              <div className="flex flex-col items-center justify-center py-10 gap-2.5">
                <Loader2 size={22} className="animate-spin text-indigo-400" />
                <span className={`text-xs font-semibold ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  Loading conversation...
                </span>
              </div>
            )}

            {/* Empty Thread State */}
            {!isLoadingMessages && messages.length === 0 && (isSuperProfile || hasUserName) && (
              <div
                className={`max-w-md mx-auto mt-6 p-6 rounded-3xl border text-center space-y-3.5 ${cardBg}`}
              >
                <ImageWithFallback
                  src={peerAvatar}
                  alt={peerName}
                  fallbackText={peerName}
                  className="w-14 h-14 rounded-full object-cover border-2 border-indigo-400/45 mx-auto shadow-md"
                  containerClassName="w-14 h-14 rounded-full mx-auto"
                />
                <div>
                  <h3 className="text-[15px] font-extrabold tracking-tight">
                    {isSuperProfile
                      ? `Start chatting with ${peerName}`
                      : module?.name
                      ? `${module.name.replace(/\n/g, ' ')} · Direct Support`
                      : `Message ${peerName}`}
                  </h3>
                  <p
                    className={`text-xs mt-1.5 leading-relaxed ${
                      isDark ? 'text-gray-400' : 'text-gray-500'
                    }`}
                  >
                    {isSuperProfile
                      ? `${peerName} has not sent a message yet. You can send the first message anytime.`
                      : `Your messages go directly and privately to ${peerName}. Only you and ${peerName} can see this conversation.`}
                  </p>
                </div>
                {isSuperProfile && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSend(
                        undefined,
                        `Hi ${peerName}! Welcome to StudyVerse. Let me know if you need anything!`
                      )
                    }
                    className={`min-h-[42px] px-4 rounded-2xl text-xs font-bold border transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/30 text-indigo-300'
                        : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                    }`}
                  >
                    Send Welcome Greeting
                  </button>
                )}
              </div>
            )}

            {/* Low-End Phone Windowing: Load Older Messages Button */}
            {messages.length > visibleMessageLimit && (
              <div className="flex justify-center my-3">
                <button
                  type="button"
                  onClick={() => setVisibleMessageLimit((prev) => prev + 200)}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                    isDark
                      ? 'bg-[#10172C]/90 hover:bg-[#16203D] border-white/15 text-indigo-300'
                      : 'bg-white/90 hover:bg-gray-100 border-gray-200 text-indigo-700'
                  }`}
                >
                  Load earlier messages ({messages.length - visibleMessageLimit} older)
                </button>
              </div>
            )}

            {/* Grouped Message Bubbles with Day Dividers & Strict Seen Receipts */}
            {(messages.length > visibleMessageLimit
              ? messages.slice(messages.length - visibleMessageLimit)
              : messages
            ).map((msg, idx, visibleArr) => {
              const prevMsg = idx > 0 ? visibleArr[idx - 1] : null;
              const nextMsg = idx < visibleArr.length - 1 ? visibleArr[idx + 1] : null;

              const isMine = isSuperProfile
                ? msg.senderRole === 'admin'
                : msg.senderRole === 'user';

              const prevIsMine = prevMsg
                ? isSuperProfile
                  ? prevMsg.senderRole === 'admin'
                  : prevMsg.senderRole === 'user'
                : null;
              const nextIsMine = nextMsg
                ? isSuperProfile
                  ? nextMsg.senderRole === 'admin'
                  : nextMsg.senderRole === 'user'
                : null;

              const showDayDivider =
                !prevMsg ||
                new Date(prevMsg.createdAt).toDateString() !==
                  new Date(msg.createdAt).toDateString();

              const isFirstInGroup =
                showDayDivider ||
                prevIsMine !== isMine ||
                (prevMsg && msg.createdAt - prevMsg.createdAt > 180_000);
              const isLastInGroup =
                !nextMsg ||
                nextIsMine !== isMine ||
                new Date(nextMsg.createdAt).toDateString() !==
                  new Date(msg.createdAt).toDateString() ||
                nextMsg.createdAt - msg.createdAt > 180_000;

              const bubbleShape = isMine
                ? isLastInGroup
                  ? 'rounded-[20px] rounded-br-[6px]'
                  : 'rounded-[20px]'
                : isLastInGroup
                ? 'rounded-[20px] rounded-bl-[6px]'
                : 'rounded-[20px]';

              // Strict seen check: ONLY true when peer has actually opened & read at/after msg.createdAt
              const isSeen = isMine && peerLastReadAt > 0 && msg.createdAt <= peerLastReadAt;

              return (
                <React.Fragment key={msg.id}>
                  {showDayDivider && (
                    <div className="flex justify-center my-4">
                      <span
                        className={`text-[11px] font-semibold tracking-wide ${
                          isDark ? 'text-gray-400' : 'text-gray-500'
                        }`}
                      >
                        {formatDayDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
                      isFirstInGroup ? (showDayDivider ? 'mt-1' : 'mt-3.5') : 'mt-1'
                    }`}
                  >
                    {!isMine && isFirstInGroup && (
                      <span
                        className={`text-[11px] font-semibold mb-1 px-1 ${
                          isDark ? 'text-indigo-300/85' : 'text-indigo-700'
                        }`}
                      >
                        {msg.senderName || peerName}
                      </span>
                    )}

                    <div
                      className={`max-w-[84%] sm:max-w-[74%] px-4 py-2.5 text-[14px] leading-relaxed ${bubbleShape} ${
                        isMine
                          ? 'bg-gradient-to-br from-indigo-600 via-indigo-600 to-purple-600 text-white shadow-[0_6px_20px_rgba(79,70,229,0.28)]'
                          : isDark
                          ? 'bg-[#141E39] text-gray-100 border border-white/[0.1] shadow-sm'
                          : 'bg-white text-gray-900 border border-gray-200/90 shadow-sm'
                      }`}
                    >
                      {(msg.mediaId || msg.mediaUrl) && (
                        <ChatMediaAttachment
                          msg={msg}
                          chatId={activeChatId || myUserId}
                          isMine={isMine}
                          isDark={isDark}
                          onMediaLoaded={handleMediaLoaded}
                        />
                      )}
                      {(!msg.mediaId && !msg.mediaUrl) ||
                      (msg.text &&
                        msg.text !== '📷 Photo' &&
                        msg.text !== '🎬 Video' &&
                        msg.text !== '🎵 Audio' &&
                        !msg.text.startsWith('📎 ')) ? (
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      ) : null}
                    </div>

                    {isLastInGroup && (
                      <div
                        className={`flex items-center gap-1 mt-1 px-1 text-[10px] tabular-nums ${
                          isDark ? 'text-gray-500' : 'text-gray-400'
                        }`}
                      >
                        <span>{formatMsgTime(msg.createdAt)}</span>
                        {isMine &&
                          (isSeen ? (
                            <span title="Seen" aria-label="Seen" className="inline-flex items-center text-sky-400">
                              <CheckCheck size={13} />
                            </span>
                          ) : (
                            <span title="Sent" aria-label="Sent" className="inline-flex items-center opacity-75">
                              <Check size={12} />
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Jump to Latest Floating Button (static when closed; hidden while keyboard lifts input) */}
        {showScrollBottom && !viewportMetrics.isKeyboardOpen && (
          <button
            type="button"
            onClick={() => scrollMessagesToBottom(true)}
            aria-label="Scroll to latest message"
            style={{
              bottom: `calc(${bottomSafeOffset} + 76px)`,
            }}
            className={`absolute right-4 z-20 w-10 h-10 rounded-full border flex items-center justify-center shadow-lg active:scale-95 cursor-pointer ${
              isDark
                ? 'bg-[#131C36]/95 border-white/15 text-white hover:bg-[#1B2749]'
                : 'bg-white/95 border-gray-200 text-gray-800 hover:bg-gray-50'
            }`}
          >
            <ArrowDown size={16} />
          </button>
        )}

        {/* Floating Composer: Static anchor + GPU-only translate3d on chatinput so NO other component bounces */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 sm:px-6 pt-2 bg-transparent">
          <div
            ref={composerBoxRef}
            style={{
              transform: `translate3d(0, ${viewportMetrics.composerTranslateY}px, 0)`,
              transition: 'transform 110ms cubic-bezier(0.2, 0, 0, 1)',
              willChange: 'transform',
            }}
          >
            {sendError && (
              <div className="pointer-events-auto max-w-md mx-auto mb-2 px-3.5 py-2 rounded-2xl text-center text-xs font-semibold text-rose-300 bg-rose-950/90 border border-rose-500/35 backdrop-blur-md shadow-lg">
                {sendError}
              </div>
            )}

            {/* Compact Capsule ChatInput with Just Bubble Preview */}
            <div
              data-chatinput-box="true"
              className={`pointer-events-auto max-w-3xl mx-auto rounded-[28px] p-1.5 pl-2 flex items-end gap-2 transition-all duration-150 border ${
                isLowEnd ? '' : 'backdrop-blur-2xl'
              } ${
                isDark
                  ? 'bg-[#0F172F]/95 border-white/16 shadow-[0_12px_32px_rgba(0,0,0,0.55)] focus-within:border-indigo-400/65'
                  : 'bg-white/98 border-gray-200/95 shadow-[0_12px_28px_rgba(15,23,42,0.14)] focus-within:border-indigo-400'
              }`}
            >
              {isMediaEnabled && (
                <div ref={attachMenuRef} className="relative shrink-0">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSelectMediaFile(e, 'image')}
                    className="sr-only"
                    aria-hidden="true"
                    tabIndex={-1}
                  />
                  <input
                    ref={documentInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z,.json,.xml,application/pdf,application/*"
                    onChange={(e) => handleSelectMediaFile(e, 'file')}
                    className="sr-only"
                    aria-hidden="true"
                    tabIndex={-1}
                  />
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z,.json,.xml,application/pdf,text/plain"
                    onChange={(e) => handleSelectMediaFile(e)}
                    className="sr-only"
                    aria-hidden="true"
                    tabIndex={-1}
                  />

                  {/* Attach Image & Document Popup Menu */}
                  {showAttachMenu && (
                    <div
                      className={`absolute bottom-[calc(100%+12px)] left-0 w-[260px] rounded-2xl p-2 border backdrop-blur-2xl shadow-2xl z-30 animate-in fade-in slide-in-from-bottom-2 duration-150 ${
                        isDark
                          ? 'bg-[#0F172F]/96 border-white/15 text-white shadow-[0_20px_48px_rgba(0,0,0,0.65)]'
                          : 'bg-white/98 border-gray-200/95 text-gray-900 shadow-[0_18px_40px_rgba(15,23,42,0.18)]'
                      }`}
                    >
                      <div
                        className={`px-2.5 py-1.5 mb-1.5 rounded-xl flex items-center text-[11px] font-bold ${
                          isDark ? 'bg-white/[0.05] text-gray-300' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        <span>Attach File</span>
                      </div>

                      <div className="space-y-1">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setShowAttachMenu(false);
                            photoInputRef.current?.click();
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-gray-100'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-400/30 flex items-center justify-center shrink-0">
                            <ImageIcon size={15} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-tight">Photo / Image</p>
                            <p className={`text-[10px] truncate ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                              Gallery photos &amp; screenshots
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setShowAttachMenu(false);
                            documentInputRef.current?.click();
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-gray-100'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-rose-500/20 text-rose-400 border border-rose-400/30 flex items-center justify-center shrink-0">
                            <FileText size={15} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-tight">PDF &amp; Document</p>
                            <p className={`text-[10px] truncate ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                              PDF, Word, Excel, ZIP, TXT
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setShowAttachMenu(false);
                            mediaInputRef.current?.click();
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-gray-100'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 border border-cyan-400/30 flex items-center justify-center shrink-0">
                            <FolderOpen size={15} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-tight">Browse Image or Document</p>
                            <p className={`text-[10px] truncate ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                              Open device file picker
                            </p>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowAttachMenu((prev) => !prev)}
                    disabled={isSending || isPreparingMedia || (!isSuperProfile && !hasUserName)}
                    title="Attach Image or Document (+)"
                    aria-label="Attach Image or Document"
                    aria-expanded={showAttachMenu}
                    className={`w-[40px] h-[40px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer ${
                      showAttachMenu
                        ? 'bg-indigo-600 text-white border border-indigo-400 rotate-45'
                        : stagedMedia
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/45'
                        : isDark
                        ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-400/35'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200'
                    }`}
                  >
                    <Plus size={19} strokeWidth={2.5} />
                  </button>
                </div>
              )}

              {/* Just a Small Bubble Preview (No Filename Text) */}
              {isMediaEnabled && (stagedMedia || isPreparingMedia) && (
                <div className="relative shrink-0">
                  {isPreparingMedia ? (
                    <div
                      className={`w-[40px] h-[40px] rounded-full border flex items-center justify-center ${
                        isDark
                          ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-300'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-600'
                      }`}
                    >
                      <Loader2 size={15} className="animate-spin" />
                    </div>
                  ) : stagedMedia ? (
                    (() => {
                      const stagedPreviewSrc = isValidImageSrc(stagedMedia.previewDataUrl)
                        ? stagedMedia.previewDataUrl
                        : isValidImageSrc(stagedMedia.dataUrl)
                        ? stagedMedia.dataUrl
                        : isValidImageSrc(stagedImageBlobUrl)
                        ? stagedImageBlobUrl
                        : '';
                      return (
                        <div className="relative w-[40px] h-[40px] rounded-full shrink-0">
                          {stagedMedia.mediaType === 'image' && stagedPreviewSrc && !stagedPreviewError ? (
                            <img
                              src={stagedPreviewSrc}
                              alt=""
                              onError={() => setStagedPreviewError(true)}
                              className="w-[40px] h-[40px] rounded-full object-cover border-2 border-indigo-400/60 shadow-sm"
                            />
                          ) : stagedMedia.mediaType === 'image' ? (
                            <div className="w-[40px] h-[40px] rounded-full bg-indigo-500/20 border-2 border-indigo-400/50 text-indigo-300 flex items-center justify-center">
                              <ImageIcon size={16} />
                            </div>
                          ) : (
                            <div className="w-[40px] h-[40px] rounded-full bg-rose-500/20 border-2 border-rose-400/50 text-rose-300 flex items-center justify-center text-[9.5px] font-black tracking-wider">
                              {getFileExtensionBadge(
                                stagedMedia.fileName,
                                stagedMedia.mimeType
                              )}
                            </div>
                          )}
                          {!isSending && (
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setStagedMedia(null);
                                setStagedPreviewError(false);
                                scheduleViewportSyncBurst();
                              }}
                              title="Remove"
                              aria-label="Remove attachment"
                              className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-md border border-black/30 cursor-pointer"
                            >
                              <X size={10} strokeWidth={2.8} />
                            </button>
                          )}
                        </div>
                      );
                    })()
                  ) : null}
                </div>
              )}

                <textarea
                  ref={inputRef}
                  rows={1}
                  enterKeyHint="enter"
                  maxLength={10000}
                  placeholder={
                    isSending && stagedMedia
                      ? 'Sending attachment...'
                      : isPreparingMedia
                      ? 'Preparing attachment...'
                      : stagedMedia
                      ? 'Add a caption or tap plane icon to send...'
                      : isSuperProfile
                      ? `Message ${peerName}...`
                      : hasUserName
                      ? `Message ${peerName} privately...`
                      : 'Set your name first to send a message...'
                  }
                  value={inputText}
                  onFocus={() => {
                    scheduleViewportSyncBurst();
                    window.setTimeout(() => {
                      scrollMessagesToBottom(false);
                    }, 80);
                  }}
                  onBlur={() => {
                    scheduleViewportSyncBurst();
                  }}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={!isSuperProfile && !hasUserName}
                  style={{ height: '38px' }}
                  className={`flex-1 bg-transparent py-2 px-1 text-sm leading-5 resize-none overflow-y-auto max-h-[108px] focus:outline-none ${
                    isDark
                      ? 'text-white placeholder-gray-400'
                      : 'text-gray-900 placeholder-gray-500'
                  }`}
                />

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSend()}
                  disabled={
                    isSending ||
                    isPreparingMedia ||
                    (!isSuperProfile && !hasUserName) ||
                    (!inputText.trim() && !stagedMedia)
                  }
                  title="Send message"
                  aria-label="Send message"
                  className="min-w-[44px] min-h-[44px] rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(99,102,241,0.38)] active:scale-95 transition-transform cursor-pointer"
                >
                  {isSending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                </button>
              </div>
            </div>
          <div
            ref={bottomSpacerRef}
            style={{ height: bottomSafeOffset }}
            aria-hidden="true"
          />
        </div>
      </div>
    );
  };

  return (
    <div
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (
          inputRef.current &&
          document.activeElement === inputRef.current &&
          target !== inputRef.current &&
          !target?.closest('[data-chatinput-box="true"]')
        ) {
          inputRef.current.blur();
          scheduleViewportSyncBurst();
        }
      }}
      className={`fixed inset-0 z-30 flex flex-col overflow-hidden overscroll-none ${bgSurface}`}
      role="dialog"
      aria-modal="true"
      aria-label="Direct Chat"
    >
      {/* Subtle static ambient radial tint (zero blur filter cost) */}
      <div
        className="absolute inset-0 pointer-events-none opacity-60"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 18% 12%, rgba(99,102,241,0.14), transparent 45%), radial-gradient(circle at 82% 85%, rgba(16,185,129,0.08), transparent 42%)'
            : 'radial-gradient(circle at 18% 12%, rgba(99,102,241,0.10), transparent 45%), radial-gradient(circle at 82% 85%, rgba(6,182,212,0.08), transparent 42%)',
        }}
        aria-hidden="true"
      />

      {showSuperHeader && renderSuperHeader()}

      <div className="relative z-10 flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {effectiveViewMode === 'console' && isSuperProfile ? (
          renderSuperConsoleView()
        ) : (
          <>
            {isSuperProfile && renderUserInboxPane()}
            {renderChatThreadPane()}
          </>
        )}
      </div>

      {/* Owner Wallpaper Studio Modal (Per-User Wallpaper + Default Wallpaper for All Users) */}
      {isSuperProfile && showWallpaperModal && (
        <div
          onClick={() => setShowWallpaperModal(false)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border p-4 sm:p-5 space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto ${
              isDark
                ? 'bg-[#0C1224] border-white/15 text-white'
                : 'bg-white border-gray-200 text-gray-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-400/30 flex items-center justify-center shrink-0">
                  <Palette size={17} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">
                    Chat Wallpaper Studio
                  </h3>
                  <p className={`text-[11px] truncate ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    {selectedChatUser
                      ? `Assign for ${selectedChatUser.name} or set default for all users`
                      : 'Set default wallpaper for all users (when no user wallpaper is set)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWallpaperModal(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-gray-100 hover:bg-gray-200'
                }`}
              >
                <X size={15} />
              </button>
            </div>

            {/* Active Status Badges */}
            <div
              className={`p-3 rounded-2xl border text-[11px] space-y-1 ${
                isDark ? 'bg-white/[0.04] border-white/10' : 'bg-gray-50 border-gray-200'
              }`}
            >
              {selectedChatUser && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-400">
                    {selectedChatUser.name}&apos;s Wallpaper:
                  </span>
                  <span className="font-bold text-indigo-400 truncate">
                    {selectedChatUser.wallpaperUrl
                      ? CHAT_WALLPAPER_PRESETS.find((p) => p.id === selectedChatUser.wallpaperUrl)?.label ||
                        'Custom Image'
                      : 'Using Default'}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-gray-400">
                  Global Default (All Users):
                </span>
                <span className="font-bold text-emerald-400 truncate">
                  {ownerConfig.defaultChatWallpaperUrl
                    ? CHAT_WALLPAPER_PRESETS.find((p) => p.id === ownerConfig.defaultChatWallpaperUrl)?.label ||
                      'Custom Image'
                    : 'Default Clean'}
                </span>
              </div>
            </div>

            {/* Built-in Zero-Lag Presets */}
            <div className="space-y-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-400 block">
                Instant Low-End Friendly Presets (0 KB Net)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {CHAT_WALLPAPER_PRESETS.map((preset) => {
                  const isUserActive =
                    selectedChatUser &&
                    (selectedChatUser.wallpaperUrl || 'preset:default') === preset.id;
                  const isGlobalActive =
                    (ownerConfig.defaultChatWallpaperUrl || 'preset:default') === preset.id;

                  return (
                    <div
                      key={preset.id}
                      className={`p-2 rounded-2xl border space-y-2 ${
                        isUserActive || isGlobalActive
                          ? 'border-indigo-400 bg-indigo-500/10'
                          : isDark
                          ? 'border-white/10 bg-white/[0.03]'
                          : 'border-gray-200 bg-gray-50'
                      }`}
                    >
                      <div
                        className="h-11 rounded-xl border border-white/15 flex items-end p-2"
                        style={{ background: preset.previewBg }}
                      >
                        <span className="text-[11px] font-bold text-white drop-shadow">
                          {preset.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {selectedChatUser && (
                          <button
                            type="button"
                            disabled={isSavingWallpaper}
                            onClick={() => void handleApplyUserWallpaper(preset.id)}
                            className="flex-1 min-h-[30px] px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold truncate cursor-pointer disabled:opacity-50"
                          >
                            For User
                          </button>
                        )}
                        {onSaveOwnerConfig && (
                          <button
                            type="button"
                            disabled={isSavingWallpaper}
                            onClick={() => void handleApplyGlobalDefaultWallpaper(preset.id)}
                            className={`flex-1 min-h-[30px] px-2 rounded-lg text-[10px] font-bold truncate cursor-pointer disabled:opacity-50 ${
                              isDark
                                ? 'bg-white/10 hover:bg-white/20 text-emerald-300'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            All Default
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom Gallery Image Upload */}
            <div className="space-y-2 pt-1 border-t border-white/10">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-400 block">
                Custom Image Wallpaper
              </span>
              <input
                ref={wallpaperFileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  void handleUploadCustomWallpaper(
                    e,
                    selectedChatUser ? 'user' : 'global'
                  )
                }
                className="sr-only"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingWallpaper}
                  onClick={() => wallpaperFileInputRef.current?.click()}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingWallpaper ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <ImageIcon size={14} />
                  )}
                  <span>
                    {selectedChatUser
                      ? `Upload Photo for ${selectedChatUser.name}`
                      : 'Upload Default Photo for All Users'}
                  </span>
                </button>

                {selectedChatUser && selectedChatUser.wallpaperUrl && (
                  <button
                    type="button"
                    disabled={isSavingWallpaper}
                    onClick={() => void handleApplyUserWallpaper('')}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      isDark
                        ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                    }`}
                  >
                    <RotateCcw size={13} />
                    <span>Reset User</span>
                  </button>
                )}
              </div>

              {/* Optional Image URL Input */}
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="url"
                  placeholder="Or paste https:// image URL..."
                  value={wallpaperUrlDraft}
                  onChange={(e) => setWallpaperUrlDraft(e.target.value)}
                  className={`flex-1 min-h-[36px] rounded-xl px-3 text-xs border focus:outline-none ${
                    isDark
                      ? 'bg-[#070B16] border-white/15 text-white placeholder-gray-500'
                      : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                  }`}
                />
                {selectedChatUser && (
                  <button
                    type="button"
                    disabled={!wallpaperUrlDraft.trim() || isSavingWallpaper}
                    onClick={() => {
                      void handleApplyUserWallpaper(wallpaperUrlDraft.trim());
                      setWallpaperUrlDraft('');
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-indigo-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Set User
                  </button>
                )}
                {onSaveOwnerConfig && (
                  <button
                    type="button"
                    disabled={!wallpaperUrlDraft.trim() || isSavingWallpaper}
                    onClick={() => {
                      void handleApplyGlobalDefaultWallpaper(wallpaperUrlDraft.trim());
                      setWallpaperUrlDraft('');
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Set Default
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
