import { AppModule, OwnerConfig, UserConfig } from './types';

export const INITIAL_MODULES: AppModule[] = [
  {
    "id": 1,
    "name": "Ratna BhAi",
    "desc": "Your 24/7 AI Tutor",
    "tag": "POPULAR",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Bot",
    "iconBg": "bg-[#2A2E3D] text-white"
  },
  {
    "id": 2,
    "name": "Physics Wallah",
    "desc": "Access PW Premium Lectures",
    "tag": "PW",
    "tagBg": "bg-[#3156E3]",
    "iconName": "Book",
    "iconBg": "bg-white text-black",
    "url": "https://pwthor.live/study/batches"
  },
  {
    "id": 3,
    "name": "Unacademy",
    "desc": "Browse Batches &\nLectures",
    "tag": "NEW",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "PlaySquare",
    "iconBg": "bg-[#00B4D8] text-white",
    "url": "https://deltastudy.site/study-v2/batches"
  },
  {
    "id": 4,
    "name": "Next Toppers",
    "desc": "Premium Courses &\nMaterial",
    "tag": "COURSES",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "GraduationCap",
    "iconBg": "bg-[#00C49F] text-white"
  },
  {
    "id": 5,
    "name": "KGS",
    "desc": "Khan Global Studies",
    "tag": "PREMIUM",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Globe",
    "iconBg": "bg-white text-blue-800"
  },
  {
    "id": 6,
    "name": "Vidyakul",
    "desc": "Regional Boards\nBatches",
    "tag": "NEW",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Video",
    "iconBg": "bg-[#5B63E6] text-white"
  },
  {
    "id": 7,
    "name": "Anime Speaks",
    "desc": "Watch Movies, Series &\nAnime for Free",
    "tag": "MOVIES",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Film",
    "iconBg": "bg-white text-purple-600"
  },
  {
    "id": 8,
    "name": "Real OTT\nSelling",
    "desc": "OTT Subscriptions at\nLow Prices",
    "tag": "OTT",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Tv",
    "iconBg": "bg-slate-800 text-white"
  },
  {
    "id": 9,
    "name": "Coupon Wallah",
    "desc": "Exclusive PW Coupon\nCodes",
    "tag": "COUPONS",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Tag",
    "iconBg": "bg-[#E33171] text-white"
  },
  {
    "id": 10,
    "name": "Chill Ratna",
    "desc": "Feel High Quality Music",
    "tag": "MUSIC",
    "tagBg": "bg-[#5B63E6]",
    "iconName": "Music",
    "iconBg": "bg-[#E3315B] text-white"
  },
  {
    "id": 11,
    "name": "Support Bot",
    "desc": "Get Help & Support",
    "tag": "HELP",
    "tagBg": "bg-[#3156E3]",
    "iconName": "MessageCircle",
    "iconBg": "bg-[#1A1D27] text-white"
  }
];

export const DEFAULT_OWNER: OwnerConfig = {
  "name": "Owner_Official",
  "avatarUrl": "https://i.ibb.co/ns3LTFwp/Picsart-26-02-28-11-29-26-443.jpg",
  "title": "Platform Administrator & Creator",
  "bio": "Creator and maintainer of this platform. Dedicated to providing the best learning experience for students.",
  "quote": "Gold medals aren't really made of gold. They're made of sweat, determination, and a hard-to-find alloy called guts.",
  "quoteAuthor": "Dan Gable",
  "adminPin": "7777"
};

export const DEFAULT_USER: UserConfig = {
  name: '',
  avatarUrl: '',
  isFirstTime: true,
};
