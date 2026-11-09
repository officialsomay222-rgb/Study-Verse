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
}

export interface UserConfig {
  name: string;
  avatarUrl: string;
  isFirstTime: boolean;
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
  password: string;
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
  teamMembers?: TeamMemberAccount[];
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

