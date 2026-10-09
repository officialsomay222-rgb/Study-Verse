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

export interface OwnerConfig {
  name: string;
  avatarUrl: string;
  title: string;
  bio: string;
  quote: string;
  quoteAuthor: string;
  adminPin?: string;
}

export interface GlassSettings {
  blur: number; // in px: 0 to 40
  opacity: number; // in %: 10 to 95
  specularIntensity: number; // in %: 0 to 100
  glowIntensity: number; // in %: 0 to 100
  lowEndPerformanceMode: boolean; // lowers blur & shadow passes for smooth 60fps
}

export const DEFAULT_GLASS_SETTINGS: GlassSettings = {
  blur: 16,
  opacity: 65,
  specularIntensity: 80,
  glowIntensity: 70,
  lowEndPerformanceMode: false,
};
