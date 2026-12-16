export type AppRole = 'owner' | 'admin' | 'vip' | 'user';
export type ManagedUserRole = 'user' | 'vip' | 'admin';
export type AccountStatus = 'active' | 'disabled' | 'banned' | 'removed';

export interface UserRoleOverride {
  role: ManagedUserRole;
  status?: AccountStatus;
  banUntil?: number | null;
  banReason?: string;
  updatedAt?: number;
}

export type UserAuthProvider = 'firestore' | 'google' | 'email';

export interface RegisteredUserAccount {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  role: ManagedUserRole;
  status: AccountStatus;
  banUntil?: number | null;
  banReason?: string;
  passwordHash?: string;
  authProvider?: UserAuthProvider;
  createdAt: number;
  updatedAt: number;
}

export interface SubSectionItem {
  id: number;
  name: string;
  desc: string;
  tag: string;
  tagBg: string;
  iconName?: string;
  iconBg?: string;
  url?: string;
  imageUrl?: string;
  normalUserVisible?: boolean;
}

export interface AppModule {
  id: number;
  name: string;
  desc: string;
  tag: string;
  tagBg: string;
  iconName?: string;
  iconBg: string;
  url?: string;
  imageUrl?: string;
  subSections?: SubSectionItem[];
  normalUserVisible?: boolean;
}

export interface UserConfig {
  userId?: string;
  authUid?: string;
  username?: string;
  email?: string;
  role?: AppRole;
  name: string;
  avatarUrl: string;
  isFirstTime: boolean;
  createdAt?: number;
  profileSyncVersion?: number;
}

export interface SuperProfileState {
  activated: boolean;
  username: string;
  activatedAt: number;
  token?: string;
}

export interface TeamChatAccessState {
  activated: boolean;
  memberId: string;
  userId: string;
  name: string;
  chatId: string;
  activatedAt: number;
  token?: string;
}

export interface ChatUserProfile {
  userId: string;
  name: string;
  avatarUrl: string;
  createdAt: number;
  updatedAt: number;
  lastMessageText?: string;
  lastMessageAt?: number;
  lastMessageSenderRole?: 'user' | 'admin';
  unreadByAdmin?: number;
  unreadByUser?: number;
  isOnline?: boolean;
  lastSeenAt?: number;
  lastLeftAt?: number;
  visitCount?: number;
  totalTimeSpentSec?: number;
  lastSessionDurationSec?: number;
  deviceLabel?: string;
  timezone?: string;
  screenSize?: string;
  lastAction?: string;
  hasSetName?: boolean;
  pinnedByAdmin?: boolean;
  pinnedAt?: number;
  adminLastReadAt?: number;
  userLastReadAt?: number;
  wallpaperUrl?: string;
}

export interface ChatMessage {
  id: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  createdAt: number;
  mediaId?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'file';
  mediaName?: string;
  mediaMimeType?: string;
  mediaSize?: number;
  mediaUrl?: string;
}

export type ThemeId =
  | 'liquid-dark'
  | 'liquid-light'
  | 'cyber-neon'
  | 'sunset-rose'
  | 'midnight-oled'
  | 'cosmic-purple'
  | 'full-of-glass';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  category: 'dark' | 'light';
  description: string;
  badge: string;
  previewColors: string[];
  ambientColors: {
    orb1: string;
    orb2: string;
    orb3: string;
  };
  accentColor: string;
}

export type AdminRole = 'owner' | 'team';

export interface TeamMemberAccount {
  id: string;
  userId: string;
  password?: string;
  passwordHash?: string;
  name: string;
  active: boolean;
  createdAt: number;
}

export interface OwnerConfig {
  name: string;
  avatarUrl: string;
  title: string;
  bio: string;
  quote: string;
  quoteAuthor: string;
  adminPin?: string;
  ownerId?: string;
  ownerPassword?: string;
  ownerPasswordHash?: string;
  teamMembers?: TeamMemberAccount[];
  userRoles?: Record<string, UserRoleOverride>;
  defaultChatWallpaperUrl?: string;
}

export type NavBarMode = 'auto' | 'island-swipe' | 'three-button';

export interface GlassSettings {
  blur: number; // in px: 0 to 40
  opacity: number; // in %: 10 to 95
  specularIntensity: number; // in %: 0 to 100
  glowIntensity: number; // in %: 0 to 100
  lowEndPerformanceMode: boolean; // Ultra-Lite mode for low-end phones
  doomLoadingEnabled?: boolean; // Doomloading: cuts heavy DOM elements & blocks heavy memory cache
  navBarMode?: NavBarMode; // Phone navigation mode: 'auto' | 'island-swipe' | 'three-button'
}

export const DEFAULT_GLASS_SETTINGS: GlassSettings = {
  blur: 0,
  opacity: 82,
  specularIntensity: 90,
  glowIntensity: 80,
  lowEndPerformanceMode: true,
  doomLoadingEnabled: true,
  navBarMode: 'auto',
};

export interface StudyVerseNativeAuthResult {
  idToken: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
}

export interface StudyVerseNativeAuthBridge {
  isAvailable: boolean;
  signIn: (webClientId?: string) => Promise<StudyVerseNativeAuthResult>;
  signOut: () => Promise<void> | void;
}

declare global {
  interface Window {
    StudyVerseNativeAuth?: StudyVerseNativeAuthBridge;
  }
}


