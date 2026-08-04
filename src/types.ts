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

export interface OwnerConfig {
  name: string;
  avatarUrl: string;
  title: string;
  bio: string;
  quote: string;
  quoteAuthor: string;
  adminPin?: string;
}
