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
  | 'cosmic-purple';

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

export interface OwnerConfig {
  name: string;
  avatarUrl: string;
  title: string;
  bio: string;
  quote: string;
  quoteAuthor: string;
  adminPin?: string;
}
