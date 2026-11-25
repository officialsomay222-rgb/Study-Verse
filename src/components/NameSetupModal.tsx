import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  Check,
  Image as ImageIcon,
  Upload,
  Camera,
  Loader2,
  X,
  ArrowRight,
} from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';
import { compressImageFileLightweight } from '../utils/imageProcessor';
import {
  useVisualViewportKeyboard,
  scrollFocusedFieldIntoView,
} from '../utils/safeArea';

interface NameSetupModalProps {
  isOpen: boolean;
  currentName: string;
  currentAvatar: string;
  onSave: (name: string, avatarUrl: string) => void;
  onClose?: () => void;
  isFirstTime?: boolean;
  isDark?: boolean;
}

const toSvgDataUri = (svg: string): string => {
  const compact = svg.replace(/\s+/g, ' ').trim();
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    return `data:image/svg+xml;base64,${window.btoa(compact)}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(compact)}`;
};

export const PRESET_BOT_ITEMS = [
  {
    label: 'Cyber',
    url: toSvgDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#4F46E5"/>
            <stop offset="100%" stop-color="#7C3AED"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="60" fill="url(#bg1)"/>
        <line x1="60" y1="16" x2="60" y2="30" stroke="#A5F3FC" stroke-width="4" stroke-linecap="round"/>
        <circle cx="60" cy="14" r="6" fill="#22D3EE"/>
        <rect x="26" y="32" width="68" height="58" rx="18" fill="#1E1B4B" stroke="#818CF8" stroke-width="3"/>
        <rect x="18" y="50" width="8" height="20" rx="4" fill="#6366F1"/>
        <rect x="94" y="50" width="8" height="20" rx="4" fill="#6366F1"/>
        <rect x="35" y="44" width="50" height="24" rx="10" fill="#0F172A"/>
        <circle cx="48" cy="56" r="5.5" fill="#22D3EE"/>
        <circle cx="72" cy="56" r="5.5" fill="#22D3EE"/>
        <path d="M48 77 Q60 85 72 77" fill="none" stroke="#A5B4FC" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M36 96 Q60 112 84 96 L84 120 L36 120 Z" fill="#312E81"/>
      </svg>
    `),
  },
  {
    label: 'Kitty',
    url: toSvgDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="bg2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#059669"/>
            <stop offset="100%" stop-color="#0D9488"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="60" fill="url(#bg2)"/>
        <polygon points="30,44 36,18 54,34" fill="#064E3B" stroke="#6EE7B7" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="90,44 84,18 66,34" fill="#064E3B" stroke="#6EE7B7" stroke-width="3" stroke-linejoin="round"/>
        <rect x="26" y="34" width="68" height="56" rx="22" fill="#064E3B" stroke="#34D399" stroke-width="3"/>
        <rect x="34" y="46" width="52" height="26" rx="12" fill="#022C22"/>
        <circle cx="48" cy="59" r="5.5" fill="#FDE047"/>
        <circle cx="72" cy="59" r="5.5" fill="#FDE047"/>
        <polygon points="56,70 64,70 60,75" fill="#6EE7B7"/>
        <path d="M51 79 Q60 85 69 79" fill="none" stroke="#A7F3D0" stroke-width="3" stroke-linecap="round"/>
        <path d="M38 96 Q60 112 82 96 L82 120 L38 120 Z" fill="#047857"/>
      </svg>
    `),
  },
  {
    label: 'Astro',
    url: toSvgDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="bg3" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#F59E0B"/>
            <stop offset="100%" stop-color="#EA580C"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="60" fill="url(#bg3)"/>
        <circle cx="60" cy="58" r="34" fill="#FFFBEB" stroke="#FDE68A" stroke-width="3"/>
        <rect x="34" y="40" width="52" height="32" rx="14" fill="#1E293B"/>
        <rect x="44" y="51" width="10" height="10" rx="5" fill="#38BDF8"/>
        <rect x="66" y="51" width="10" height="10" rx="5" fill="#38BDF8"/>
        <path d="M50 78 L70 78" stroke="#F97316" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="24" cy="58" r="5" fill="#FDE68A"/>
        <circle cx="96" cy="58" r="5" fill="#FDE68A"/>
        <path d="M34 95 Q60 112 86 95 L86 120 L34 120 Z" fill="#C2410C"/>
      </svg>
    `),
  },
  {
    label: 'Holo',
    url: toSvgDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="bg4" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#E11D48"/>
            <stop offset="100%" stop-color="#9333EA"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="60" fill="url(#bg4)"/>
        <path d="M28 38 L42 24 L50 38 Z" fill="#FDA4AF"/>
        <path d="M92 38 L78 24 L70 38 Z" fill="#FDA4AF"/>
        <rect x="26" y="34" width="68" height="56" rx="24" fill="#3B0764" stroke="#F472B6" stroke-width="3"/>
        <circle cx="46" cy="58" r="12" fill="#1E1B4B" stroke="#F9A8D4" stroke-width="2.5"/>
        <circle cx="74" cy="58" r="12" fill="#1E1B4B" stroke="#F9A8D4" stroke-width="2.5"/>
        <circle cx="46" cy="58" r="5" fill="#38BDF8"/>
        <circle cx="74" cy="58" r="5" fill="#38BDF8"/>
        <polygon points="56,67 64,67 60,76" fill="#FBBF24"/>
        <path d="M38 96 Q60 112 82 96 L82 120 L38 120 Z" fill="#701A75"/>
      </svg>
    `),
  },
];

const resolveInitialAvatar = (raw?: string): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed || /images\.unsplash\.com\/photo-/i.test(trimmed)) {
    return PRESET_BOT_ITEMS[0].url;
  }
  return trimmed;
};

export const NameSetupModal: React.FC<NameSetupModalProps> = ({
  isOpen,
  currentName,
  currentAvatar,
  onSave,
  onClose,
  isFirstTime = false,
  isDark = true,
}) => {
  const [name, setName] = useState(currentName || '');
  const [avatarUrl, setAvatarUrl] = useState(() => resolveInitialAvatar(currentAvatar));
  const [customAvatarInput, setCustomAvatarInput] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [formError, setFormError] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { isKeyboardOpen, visibleHeight, offsetTop } = useVisualViewportKeyboard(isOpen);

  useEffect(() => {
    if (isOpen) {
      setName(currentName || '');
      setAvatarUrl(resolveInitialAvatar(currentAvatar));
      setShowCustomInput(false);
      setCustomAvatarInput('');
      setFormError('');
      setIsUploadingAvatar(false);
    }
  }, [isOpen, currentName, currentAvatar]);

  const compressImage = async (file: File): Promise<string> => {
    const out = await compressImageFileLightweight(file, {
      maxDimension: 400,
      quality: 0.55,
      maxBytes: 180_000,
    });
    if (!out) {
      throw new Error('Could not process image.');
    }
    return out;
  };

  if (!isOpen) return null;

  const cleanedName = name.trim().replace(/\s+/g, ' ');
  const letterCount = (
    cleanedName.match(/[a-zA-Z\u00C0-\u024F\u0900-\u097F\u0980-\u0DFF\u4E00-\u9FFF]/g) || []
  ).length;
  const isNameReady = cleanedName.length >= 3 && letterCount >= 3;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) {
      if (inputEl) inputEl.value = '';
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setFormError('Selected image is too large. Please choose a photo under 20MB.');
      if (inputEl) inputEl.value = '';
      return;
    }

    setIsUploadingAvatar(true);
    try {
      setFormError('');
      const compressedBase64 = await compressImage(file);
      setAvatarUrl(compressedBase64);
      setShowCustomInput(false);
    } catch (err) {
      console.error(err);
      setFormError('Failed to process image. Please try another photo.');
    } finally {
      if (inputEl) {
        inputEl.value = '';
      }
      setIsUploadingAvatar(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isNameReady) {
      setFormError('Name must be more than 2 letters (at least 3 letters).');
      return;
    }
    if (/^(visitor|member|guest|user)\s*[a-zA-Z0-9_-]*$/i.test(cleanedName)) {
      setFormError('Please enter your real name instead of a generic label.');
      return;
    }
    setFormError('');
    onSave(cleanedName, avatarUrl);
  };

  const overlayViewportStyle: React.CSSProperties | undefined =
    isKeyboardOpen && visibleHeight > 0
      ? {
          top: `${offsetTop}px`,
          bottom: 'auto',
          height: `${visibleHeight}px`,
        }
      : undefined;

  const sheetMaxHeightStyle: React.CSSProperties | undefined =
    isKeyboardOpen && visibleHeight > 0
      ? { maxHeight: `${Math.max(240, visibleHeight - 12)}px` }
      : undefined;

  return (
    <div
      style={overlayViewportStyle}
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 backdrop-blur-xl animate-in fade-in duration-200 ${
        isDark ? 'bg-black/80' : 'bg-slate-900/40'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={isFirstTime ? 'Welcome to StudyVerse' : 'Edit Profile'}
    >
      <div
        style={sheetMaxHeightStyle}
        className={`w-full sm:max-w-md max-h-[94dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-t-[2rem] sm:rounded-[2rem] relative border-t sm:border liquid-glass-surface liquid-specular-rim ${
          isDark
            ? 'bg-[#0B101E]/95 text-white border-white/15 shadow-[0_-12px_48px_rgba(0,0,0,0.65)] sm:shadow-[0_24px_64px_rgba(0,0,0,0.75)]'
            : 'bg-white/95 text-slate-900 border-slate-200/90 shadow-[0_-12px_40px_rgba(15,23,42,0.16)] sm:shadow-[0_24px_60px_rgba(15,23,42,0.18)]'
        }`}
      >
        {/* Subtle top edge highlight */}
        <div
          className="absolute top-0 inset-x-10 h-[1.5px] bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Mobile drag handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0" aria-hidden="true">
          <span
            className={`w-10 h-1 rounded-full ${
              isDark ? 'bg-white/20' : 'bg-slate-300'
            }`}
          />
        </div>

        {/* Scrollable body */}
        <form
          onSubmit={handleSubmit}
          className={`flex-1 overflow-y-auto overscroll-contain px-5 pt-2.5 sm:p-7 space-y-4 ${
            isKeyboardOpen
              ? 'pb-4'
              : 'pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]'
          }`}
        >
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p
                className={`text-xs font-semibold tracking-tight ${
                  isDark ? 'text-indigo-300' : 'text-indigo-600'
                }`}
              >
                {isFirstTime ? 'StudyVerse Portal' : 'Profile Settings'}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight mt-0.5">
                {isFirstTime ? 'Create Your Profile' : 'Edit Profile'}
              </h2>
              {!isKeyboardOpen && (
                <p
                  className={`text-xs sm:text-[13px] leading-relaxed mt-1 ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  {isFirstTime
                    ? 'Enter your name and pick a gallery photo or bot avatar.'
                    : 'Update your display name and profile picture.'}
                </p>
              )}
            </div>

            {!isFirstTime && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className={`min-w-[44px] min-h-[44px] -mr-1.5 -mt-1 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  isDark
                    ? 'text-slate-300 hover:bg-white/10'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <X size={20} />
              </button>
            )}
          </div>

          {/* Display Name Input (placed high so it always stays visible above keyboard) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-display-name"
                className={`text-xs font-semibold ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Display Name
              </label>
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  isNameReady
                    ? isDark
                      ? 'text-emerald-400'
                      : 'text-emerald-600'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-500'
                }`}
              >
                {letterCount}/3+ letters
              </span>
            </div>

            <div className="relative">
              <div
                className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <User size={18} />
              </div>
              <input
                id="profile-display-name"
                type="text"
                required
                minLength={3}
                maxLength={60}
                autoCapitalize="words"
                autoComplete="name"
                enterKeyHint="done"
                placeholder="Enter your name (e.g. Somay)"
                value={name}
                onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError('');
                }}
                className={`w-full min-h-[48px] border text-base sm:text-sm rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 transition-all font-semibold ${
                  isDark
                    ? 'bg-white/[0.06] border-white/15 text-white placeholder-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
            </div>

            {formError && (
              <p
                className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
                  isDark
                    ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                    : 'text-rose-700 bg-rose-50 border-rose-200'
                }`}
              >
                {formError}
              </p>
            )}
          </div>

          {/* Compact Avatar Spotlight + Gallery Upload */}
          <div
            className={`flex items-center gap-4 p-3.5 rounded-2xl border ${
              isDark
                ? 'bg-white/[0.03] border-white/10'
                : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <div className="relative shrink-0">
              <div
                className={`w-18 h-18 sm:w-20 sm:h-20 rounded-full overflow-hidden p-0.5 border-2 shadow-lg ${
                  isDark
                    ? 'border-indigo-400/70 bg-[#11172A]'
                    : 'border-indigo-500/60 bg-white'
                }`}
              >
                <ImageWithFallback
                  src={avatarUrl}
                  alt="Avatar Preview"
                  fallbackText={name || 'User'}
                  className="w-full h-full rounded-full object-cover"
                />
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload photo from gallery"
                className="absolute -bottom-1.5 -right-1.5 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
              >
                <span
                  className={`w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-md border-2 ${
                    isDark ? 'border-[#0B101E]' : 'border-white'
                  }`}
                >
                  <Camera size={14} />
                </span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
            />

            <div className="flex-1 min-w-0 space-y-2">
              <p
                className={`text-xs font-semibold ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}
              >
                Profile Photo
              </p>
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.07] hover:bg-white/[0.12] text-indigo-200 border-white/15'
                    : 'bg-white hover:bg-indigo-50 text-indigo-700 border-slate-200 shadow-xs'
                }`}
              >
                {isUploadingAvatar ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Processing...
                  </>
                ) : (
                  <>
                    <Upload size={15} /> Choose Photo from Gallery
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 4-Column Premade Bot Avatar Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-semibold ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                Premade Bot Avatars
              </span>
              <button
                type="button"
                onClick={() => setShowCustomInput(!showCustomInput)}
                className={`min-h-[36px] px-2 -mr-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-700'
                }`}
              >
                <ImageIcon size={13} />
                <span>{showCustomInput ? 'Hide URL' : 'Use Web URL'}</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {PRESET_BOT_ITEMS.map((item, idx) => {
                const isSelected = avatarUrl === item.url && !showCustomInput;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setAvatarUrl(item.url);
                      setShowCustomInput(false);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-1.5 py-2 px-1 rounded-2xl border transition-all active:scale-95 cursor-pointer min-h-[72px] ${
                      isSelected
                        ? isDark
                          ? 'bg-indigo-500/20 border-indigo-400 text-white shadow-sm'
                          : 'bg-indigo-50 border-indigo-500 text-indigo-900 shadow-xs'
                        : isDark
                        ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="relative">
                      <ImageWithFallback
                        src={item.url}
                        alt={`${item.label} Bot Avatar`}
                        className="w-10 h-10 rounded-full object-cover"
                        fallbackText={`B${idx + 1}`}
                      />
                      {isSelected && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-indigo-500 text-white rounded-full flex items-center justify-center shadow">
                          <Check size={10} strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {showCustomInput && (
              <div className="pt-1">
                <input
                  type="url"
                  inputMode="url"
                  placeholder="https://example.com/avatar.jpg"
                  value={customAvatarInput}
                  onFocus={(e) => scrollFocusedFieldIntoView(e.currentTarget)}
                  onChange={(e) => {
                    setCustomAvatarInput(e.target.value);
                    if (e.target.value.trim()) setAvatarUrl(e.target.value.trim());
                  }}
                  className={`w-full min-h-[46px] border rounded-xl px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/35 focus:border-indigo-500 ${
                    isDark
                      ? 'bg-white/[0.06] border-white/15 text-white placeholder-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                  }`}
                />
              </div>
            )}
          </div>

          {/* Thumb-Zone Action Buttons */}
          <div className="flex items-center gap-3 pt-1">
            {!isFirstTime && onClose && (
              <button
                type="button"
                onClick={onClose}
                className={`min-h-[48px] flex-1 py-3 px-4 rounded-2xl font-bold text-sm transition-colors border cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.1] text-slate-200 border-white/15'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                }`}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="min-h-[48px] flex-1 py-3 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 transition-all active:scale-[0.98] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isFirstTime ? 'Continue' : 'Save Profile'}</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
