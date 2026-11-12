import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Send,
  Search,
  MessageCircle,
  ShieldCheck,
  Users,
  CheckCheck,
  UserPlus,
  Lock,
  RefreshCw,
  Copy,
  Check,
  Hash,
  X,
} from 'lucide-react';
import {
  AppModule,
  ChatMessage,
  ChatUserProfile,
  OwnerConfig,
  UserConfig,
} from '../types';
import {
  createOrOpenChatUserById,
  fetchAllChatUsersFromServer,
  getOrCreateDeviceUserId,
  markDirectChatAsRead,
  sendDirectChatMessage,
  subscribeToChatMessages,
} from '../firebase';
import { ImageWithFallback } from './ImageWithFallback';
import { sanitizeDisplayText } from '../utils/security';

interface DirectChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  module?: AppModule | null;
  user: UserConfig;
  ownerConfig: OwnerConfig;
  isSuperProfile: boolean;
  chatUsers: ChatUserProfile[];
  onUsersSynced?: (users: ChatUserProfile[]) => void;
  onOpenNameModal: () => void;
  isDark: boolean;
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

function formatMsgTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DirectChatModal: React.FC<DirectChatModalProps> = ({
  isOpen,
  onClose,
  module,
  user,
  ownerConfig,
  isSuperProfile,
  chatUsers,
  onUsersSynced,
  onOpenNameModal,
  isDark,
}) => {
  const myUserId = useMemo(() => getOrCreateDeviceUserId(user.userId), [user.userId]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread'>('all');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [showAddById, setShowAddById] = useState(false);
  const [manualUserId, setManualUserId] = useState('');
  const [manualUserName, setManualUserName] = useState('');
  const [addByIdError, setAddByIdError] = useState('');
  const [isOpeningById, setIsOpeningById] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Determine active chat room ID:
  // Regular users are strictly locked to their own private room (myUserId <-> Admin)
  // Super Profile Admin opens whichever user they selected
  const activeChatId = isSuperProfile ? selectedUserId : myUserId;

  const selectedChatUser = useMemo(() => {
    if (!isSuperProfile || !selectedUserId) return null;
    return chatUsers.find((u) => u.userId === selectedUserId) || null;
  }, [isSuperProfile, selectedUserId, chatUsers]);

  // Filtered user list for Super Profile inbox (searches both name AND userId)
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chatUsers.filter((u) => {
      if (inboxFilter === 'unread' && !(u.unreadByAdmin && u.unreadByAdmin > 0)) {
        return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        (u.lastMessageText || '').toLowerCase().includes(q)
      );
    });
  }, [chatUsers, searchQuery, inboxFilter]);

  const totalUnreadForAdmin = useMemo(
    () => chatUsers.reduce((acc, u) => acc + (u.unreadByAdmin || 0), 0),
    [chatUsers]
  );

  // Refresh all users fresh from Firestore server whenever Super Profile opens inbox
  const handleRefreshUsers = async () => {
    if (!isSuperProfile || isRefreshingUsers) return;
    setIsRefreshingUsers(true);
    const list = await fetchAllChatUsersFromServer();
    if (list.length > 0 && onUsersSynced) {
      onUsersSynced(list);
    }
    setIsRefreshingUsers(false);
  };

  useEffect(() => {
    if (isOpen && isSuperProfile) {
      handleRefreshUsers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isSuperProfile]);

  const handleCopyUserId = (idToCopy: string) => {
    navigator.clipboard?.writeText(idToCopy).then(() => {
      setCopiedId(idToCopy);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleOpenChatById = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddByIdError('');
    const cleanId = manualUserId.trim().replace(/^@/, '').replace(/\s+/g, '_');
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
      setAddByIdError('User ID must be 3+ characters (letters, numbers, _ or -).');
      return;
    }

    setIsOpeningById(true);
    const profile = await createOrOpenChatUserById(cleanId, manualUserName.trim() || undefined);
    setIsOpeningById(false);

    if (!profile) {
      setAddByIdError('Could not open chat for that ID. Check connection.');
      return;
    }

    if (onUsersSynced) {
      const exists = chatUsers.some((u) => u.userId === profile.userId);
      if (!exists) {
        onUsersSynced([profile, ...chatUsers]);
      }
    }

    setSelectedUserId(profile.userId);
    setManualUserId('');
    setManualUserName('');
    setShowAddById(false);
  };

  // Lock body scroll when full-screen chat is open
  useEffect(() => {
    if (!isOpen) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSuperProfile && selectedUserId) {
          setSelectedUserId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSuperProfile, selectedUserId, onClose]);

  // Reset selected chat when closing
  useEffect(() => {
    if (!isOpen) {
      setSelectedUserId(null);
      setSearchQuery('');
      setSendError('');
    }
  }, [isOpen]);

  // Real-time Firestore listener ONLY for the currently active chat room (0 background listener waste)
  useEffect(() => {
    if (!isOpen || !activeChatId) {
      setMessages([]);
      return;
    }

    const unsubscribe = subscribeToChatMessages(
      activeChatId,
      (msgs) => {
        setMessages(msgs);
        markDirectChatAsRead(activeChatId, isSuperProfile ? 'admin' : 'user');
      },
      () => {
        // Error already logged cleanly
      }
    );

    markDirectChatAsRead(activeChatId, isSuperProfile ? 'admin' : 'user');

    return () => unsubscribe();
  }, [isOpen, activeChatId, isSuperProfile]);

  // Scroll smoothly to latest message
  useEffect(() => {
    if (!isOpen || !activeChatId) return;
    const id = requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [messages.length, isOpen, activeChatId]);

  if (!isOpen || typeof document === 'undefined') return null;

  const hasUserName = Boolean(user.name && user.name.trim().length > 0);

  const handleSend = async (e?: React.FormEvent, presetText?: string) => {
    e?.preventDefault();
    if (!activeChatId || isSending) return;

    if (!isSuperProfile && !hasUserName) {
      onOpenNameModal();
      return;
    }

    const cleanText = sanitizeDisplayText(presetText ?? inputText, 2000);
    if (!cleanText) return;

    const targetChatId = isSuperProfile ? activeChatId : myUserId;
    if (!targetChatId) return;

    setSendError('');
    if (!presetText) setInputText('');
    setIsSending(true);

    const ok = await sendDirectChatMessage({
      chatId: targetChatId,
      senderRole: isSuperProfile ? 'admin' : 'user',
      senderName: sanitizeDisplayText(
        isSuperProfile ? ownerConfig.name || 'Owner' : user.name,
        60
      ),
      text: cleanText,
      userFallbackProfile: isSuperProfile
        ? selectedChatUser
          ? {
              name: selectedChatUser.name,
              avatarUrl: selectedChatUser.avatarUrl,
              createdAt: selectedChatUser.createdAt,
            }
          : undefined
        : {
            name: user.name.trim(),
            avatarUrl: user.avatarUrl || '',
            createdAt: user.createdAt || Date.now(),
          },
    });

    setIsSending(false);
    if (!ok) {
      setSendError('Message could not be sent. Please check your connection.');
      if (!presetText) setInputText(cleanText);
    } else {
      inputRef.current?.focus();
    }
  };

  const bgSurface = isDark
    ? 'bg-[#070913] text-white'
    : 'bg-[#F4F6FB] text-gray-900';

  const headerSurface = isDark
    ? 'bg-[#0D1326]/95 border-white/10'
    : 'bg-white/95 border-gray-200';

  const cardBg = isDark
    ? 'bg-[#121932]/85 border-white/10'
    : 'bg-white border-gray-200/80';

  const renderUserInboxPane = () => (
    <div
      className={`flex flex-col h-full ${
        selectedUserId ? 'hidden md:flex' : 'flex'
      } md:w-[340px] md:shrink-0 md:border-r ${
        isDark ? 'border-white/10 bg-[#0A0F1F]' : 'border-gray-200 bg-white'
      }`}
    >
      {/* Inbox Header */}
      <div
        className={`px-4 py-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${headerSurface}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Home"
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isDark
                ? 'bg-white/10 hover:bg-white/15 text-white'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
            }`}
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-extrabold text-sm tracking-tight truncate">
                Super Profile Chat
              </h1>
              <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
            </div>
            <p
              className={`text-[11px] tabular-nums ${
                isDark ? 'text-gray-400' : 'text-gray-500'
              }`}
            >
              {chatUsers.length} user{chatUsers.length === 1 ? '' : 's'}
              {totalUnreadForAdmin > 0 ? ` • ${totalUnreadForAdmin} unread` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRefreshUsers}
            disabled={isRefreshingUsers}
            title="Sync all registered users"
            aria-label="Sync registered users"
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isDark
                ? 'bg-white/10 hover:bg-white/15 text-gray-200'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
            }`}
          >
            <RefreshCw size={14} className={isRefreshingUsers ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddById((prev) => !prev);
              setAddByIdError('');
            }}
            title="Start chat by User ID"
            className={`px-2.5 h-8 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              showAddById
                ? 'bg-indigo-600 text-white'
                : isDark
                ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-400/25'
                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
            }`}
          >
            <UserPlus size={13} />
            <span>By ID</span>
          </button>
        </div>
      </div>

      {/* Add / Open Chat by User ID Panel */}
      {showAddById && (
        <form
          onSubmit={handleOpenChatById}
          className={`p-3 border-b space-y-2 shrink-0 ${
            isDark
              ? 'bg-indigo-950/35 border-indigo-400/20'
              : 'bg-indigo-50/70 border-indigo-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400 flex items-center gap-1">
              <Hash size={12} /> Message Any User by ID
            </span>
            <button
              type="button"
              onClick={() => setShowAddById(false)}
              className="text-gray-400 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
          <input
            type="text"
            placeholder="Paste User ID (e.g. u_abc123...)"
            value={manualUserId}
            onChange={(e) => setManualUserId(e.target.value)}
            className={`w-full rounded-xl px-3 py-2 text-xs font-mono border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
              isDark
                ? 'bg-[#090D16] border-white/15 text-white placeholder-gray-500'
                : 'bg-white border-gray-200 text-gray-900 placeholder-gray-400'
            }`}
          />
          <input
            type="text"
            placeholder="Optional Display Name (e.g. Rahul)"
            value={manualUserName}
            onChange={(e) => setManualUserName(e.target.value)}
            className={`w-full rounded-xl px-3 py-2 text-xs border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
              isDark
                ? 'bg-[#090D16] border-white/15 text-white placeholder-gray-500'
                : 'bg-white border-gray-200 text-gray-900 placeholder-gray-400'
            }`}
          />
          {addByIdError && (
            <p className="text-[11px] text-rose-400 font-semibold">{addByIdError}</p>
          )}
          <button
            type="submit"
            disabled={isOpeningById || !manualUserId.trim()}
            className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {isOpeningById ? 'Opening Chat...' : 'Open Private Chat'}
          </button>
        </form>
      )}

      {/* Search + Filter */}
      <div className="p-3 space-y-2.5 shrink-0 border-b border-black/5 dark:border-white/5">
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by name or User ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full rounded-xl pl-9 pr-3 py-2 text-xs font-medium border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
              isDark
                ? 'bg-white/[0.06] border-white/10 text-white placeholder-gray-500'
                : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
            }`}
          />
        </div>

        <div
          className={`grid grid-cols-2 p-1 rounded-xl text-xs font-bold ${
            isDark ? 'bg-white/[0.05]' : 'bg-gray-100'
          }`}
        >
          <button
            type="button"
            onClick={() => setInboxFilter('all')}
            className={`py-1.5 rounded-lg transition-all cursor-pointer tabular-nums ${
              inboxFilter === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : isDark
                ? 'text-gray-400 hover:text-white'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            All Users ({chatUsers.length})
          </button>
          <button
            type="button"
            onClick={() => setInboxFilter('unread')}
            className={`py-1.5 rounded-lg transition-all cursor-pointer tabular-nums ${
              inboxFilter === 'unread'
                ? 'bg-indigo-600 text-white shadow-sm'
                : isDark
                ? 'text-gray-400 hover:text-white'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Unread ({totalUnreadForAdmin})
          </button>
        </div>
      </div>

      {/* Signed-up Users List */}
      <div className="flex-1 overflow-y-auto overscroll-y-contain divide-y divide-black/5 dark:divide-white/5">
        {filteredUsers.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <div
              className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                isDark ? 'bg-white/5 text-gray-400' : 'bg-gray-100 text-gray-500'
              }`}
            >
              <Users size={22} />
            </div>
            <p className="text-sm font-bold">
              {chatUsers.length === 0
                ? 'No users registered yet'
                : 'No matching users'}
            </p>
            <p
              className={`text-xs max-w-[230px] mx-auto ${
                isDark ? 'text-gray-400' : 'text-gray-500'
              }`}
            >
              {chatUsers.length === 0
                ? 'As soon as users enter their name in the app, their profiles will appear here automatically.'
                : 'Try clearing your search or filter.'}
            </p>
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isSelected = u.userId === selectedUserId;
            const unread = u.unreadByAdmin || 0;
            const isSelfDevice = u.userId === myUserId;

            return (
              <button
                key={u.userId}
                type="button"
                onClick={() => setSelectedUserId(u.userId)}
                className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'bg-indigo-600/20'
                      : 'bg-indigo-50'
                    : isDark
                    ? 'hover:bg-white/[0.04]'
                    : 'hover:bg-gray-50'
                }`}
              >
                <div className="relative shrink-0">
                  <ImageWithFallback
                    src={u.avatarUrl}
                    alt={u.name}
                    fallbackText={u.name}
                    className="w-11 h-11 rounded-full object-cover border border-indigo-400/40"
                    containerClassName="w-11 h-11 rounded-full"
                  />
                  {unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500 text-white text-[10px] font-black flex items-center justify-center shadow tabular-nums">
                      {unread}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm truncate">
                      {u.name}
                      {isSelfDevice && (
                        <span className="ml-1.5 text-[10px] font-semibold opacity-60">
                          (You)
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-[10px] shrink-0 tabular-nums ${
                        unread > 0
                          ? 'text-indigo-400 font-bold'
                          : isDark
                          ? 'text-gray-500'
                          : 'text-gray-400'
                      }`}
                    >
                      {formatTimeShort(u.lastMessageAt || u.updatedAt || u.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded truncate max-w-[175px] ${
                        isDark
                          ? 'bg-white/[0.06] text-indigo-300/90'
                          : 'bg-gray-100 text-indigo-700'
                      }`}
                    >
                      ID: {u.userId}
                    </span>
                  </div>
                  <p
                    className={`text-xs truncate mt-1 ${
                      unread > 0
                        ? isDark
                          ? 'text-white font-semibold'
                          : 'text-gray-900 font-semibold'
                        : isDark
                        ? 'text-gray-400'
                        : 'text-gray-500'
                    }`}
                  >
                    {u.lastMessageText
                      ? `${u.lastMessageSenderRole === 'admin' ? 'You: ' : ''}${
                          u.lastMessageText
                        }`
                      : 'Signed up • Tap to start chat'}
                  </p>
                </div>
              </button>
            );
          })
        )}

        {chatUsers.length <= 2 && (
          <div
            className={`m-3 p-3.5 rounded-2xl border text-[11px] leading-relaxed ${
              isDark
                ? 'bg-white/[0.03] border-white/10 text-gray-400'
                : 'bg-gray-50 border-gray-200 text-gray-600'
            }`}
          >
            <p className="font-bold mb-1 text-indigo-400">
              Where are other users?
            </p>
            Users appear automatically as soon as they open the updated app or save their profile name. You can also tap <strong className="text-indigo-300">By ID</strong> above to message any User ID directly.
          </div>
        )}
      </div>
    </div>
  );

  const renderChatThreadPane = () => {
    // Desktop placeholder when Admin hasn't picked a user yet
    if (isSuperProfile && !selectedChatUser) {
      return (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div
            className={`w-16 h-16 rounded-3xl flex items-center justify-center mb-4 border ${cardBg}`}
          >
            <MessageCircle size={28} className="text-indigo-400" />
          </div>
          <h2 className="text-base font-extrabold">Select any user to chat</h2>
          <p
            className={`text-xs max-w-xs mt-1.5 leading-relaxed ${
              isDark ? 'text-gray-400' : 'text-gray-500'
            }`}
          >
            Every user who filled in their name appears on the left. Click any user to reply or start a private conversation.
          </p>
        </div>
      );
    }

    const peerName = isSuperProfile
      ? selectedChatUser?.name || 'User'
      : ownerConfig.name || 'Owner';
    const peerAvatar = isSuperProfile
      ? selectedChatUser?.avatarUrl || ''
      : ownerConfig.avatarUrl || '';
    const peerSub = isSuperProfile
      ? `Joined ${formatTimeShort(selectedChatUser?.createdAt)} • Private Admin Thread`
      : ownerConfig.title || 'Owner • Private 1-on-1 Chat';

    return (
      <div
        className={`flex-1 flex flex-col h-full min-w-0 ${
          isSuperProfile && !selectedUserId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Thread Top Bar */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${headerSurface}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (isSuperProfile) {
                  setSelectedUserId(null);
                } else {
                  onClose();
                }
              }}
              aria-label="Back"
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/10 hover:bg-white/15 text-white'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
              }`}
            >
              <ArrowLeft size={18} />
            </button>

            <ImageWithFallback
              src={peerAvatar}
              alt={peerName}
              fallbackText={peerName}
              className="w-10 h-10 rounded-full object-cover border border-indigo-400/50 shrink-0"
              containerClassName="w-10 h-10 rounded-full shrink-0"
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-extrabold text-sm tracking-tight truncate">
                  {peerName}
                </h2>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              </div>
              <p
                className={`text-[11px] truncate ${
                  isDark ? 'text-gray-400' : 'text-gray-500'
                }`}
              >
                {peerSub}
              </p>
            </div>
          </div>

          {isSuperProfile && selectedChatUser ? (
            <button
              type="button"
              onClick={() => handleCopyUserId(selectedChatUser.userId)}
              title="Copy User ID"
              className={`flex items-center gap-1.5 text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border shrink-0 cursor-pointer ${
                copiedId === selectedChatUser.userId
                  ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                  : isDark
                  ? 'bg-white/5 hover:bg-white/10 border-white/10 text-indigo-300'
                  : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-indigo-700'
              }`}
            >
              <span className="max-w-[110px] sm:max-w-[160px] truncate">
                ID: {selectedChatUser.userId}
              </span>
              {copiedId === selectedChatUser.userId ? (
                <Check size={12} />
              ) : (
                <Copy size={12} />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleCopyUserId(myUserId)}
              title="Tap to copy your Chat User ID to share with Owner"
              className={`flex items-center gap-1.5 text-[10.5px] font-mono font-bold px-2.5 py-1 rounded-lg border shrink-0 cursor-pointer ${
                copiedId === myUserId
                  ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                  : isDark
                  ? 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300'
                  : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
              }`}
            >
              <Lock size={11} className="text-indigo-400 shrink-0" />
              <span className="max-w-[100px] sm:max-w-[160px] truncate">
                {copiedId === myUserId ? 'ID Copied!' : `ID: ${myUserId}`}
              </span>
              {copiedId === myUserId ? <Check size={11} /> : <Copy size={11} />}
            </button>
          )}
        </div>

        {/* Messages Scroll Area */}
        <div
          className="flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 space-y-3"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* User Needs Profile Setup Prompt */}
          {!isSuperProfile && !hasUserName && (
            <div
              className={`max-w-md mx-auto p-5 rounded-2xl border text-center space-y-3 ${cardBg}`}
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
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Set My Name
              </button>
            </div>
          )}

          {/* Empty Thread State */}
          {messages.length === 0 && (isSuperProfile || hasUserName) && (
            <div
              className={`max-w-md mx-auto mt-6 p-5 rounded-2xl border text-center space-y-3 ${cardBg}`}
            >
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mx-auto">
                <MessageCircle size={22} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold">
                  {isSuperProfile
                    ? `Start chatting with ${peerName}`
                    : module?.name
                    ? `${module.name.replace(/\n/g, ' ')} • Direct Support`
                    : `Message ${peerName}`}
                </h3>
                <p
                  className={`text-xs mt-1 leading-relaxed ${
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
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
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

          {/* Message Bubbles */}
          {messages.map((msg) => {
            const isMine = isSuperProfile
              ? msg.senderRole === 'admin'
              : msg.senderRole === 'user';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-[13.5px] leading-relaxed shadow-sm ${
                    isMine
                      ? 'bg-gradient-to-br from-indigo-600 to-purple-600 text-white rounded-br-sm'
                      : isDark
                      ? 'bg-[#17203B] text-gray-100 border border-white/10 rounded-bl-sm'
                      : 'bg-white text-gray-900 border border-gray-200 rounded-bl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                </div>
                <div
                  className={`flex items-center gap-1 mt-1 px-1 text-[10px] tabular-nums ${
                    isDark ? 'text-gray-500' : 'text-gray-400'
                  }`}
                >
                  <span>{formatMsgTime(msg.createdAt)}</span>
                  {isMine && <CheckCheck size={12} className="text-indigo-400" />}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Error Toast if failed */}
        {sendError && (
          <div className="px-4 py-1.5 text-center text-xs font-semibold text-rose-400 bg-rose-500/10 border-t border-rose-500/20">
            {sendError}
          </div>
        )}

        {/* Message Composer */}
        <form
          onSubmit={(e) => handleSend(e)}
          className={`p-3 border-t shrink-0 ${headerSurface}`}
        >
          <div className="max-w-3xl mx-auto flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              maxLength={2000}
              placeholder={
                isSuperProfile
                  ? `Message ${peerName}...`
                  : hasUserName
                  ? `Message ${peerName} privately...`
                  : 'Set your name first to send a message...'
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={!isSuperProfile && !hasUserName}
              className={`flex-1 rounded-2xl px-4 py-3 text-sm border focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                isDark
                  ? 'bg-white/[0.06] border-white/10 text-white placeholder-gray-500'
                  : 'bg-gray-100 border-gray-200 text-gray-900 placeholder-gray-500'
              }`}
            />
            <button
              type="submit"
              disabled={
                isSending ||
                (!isSuperProfile && !hasUserName) ||
                !inputText.trim()
              }
              aria-label="Send message"
              className="w-11 h-11 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-45 text-white flex items-center justify-center shrink-0 shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Send size={18} />
            </button>
          </div>
        </form>
      </div>
    );
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] w-screen h-[100dvh] flex flex-col md:flex-row overflow-hidden animate-in fade-in duration-150 ${bgSurface}`}
      role="dialog"
      aria-modal="true"
      aria-label="Direct Chat"
    >
      {isSuperProfile && renderUserInboxPane()}
      {renderChatThreadPane()}
    </div>,
    document.body
  );
};
