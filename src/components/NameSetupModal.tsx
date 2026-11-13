import React, { useState, useRef, useEffect } from 'react';
import { User, Sparkles, Check, Image as ImageIcon, Upload, Camera } from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';

interface NameSetupModalProps {
  isOpen: boolean;
  currentName: string;
  currentAvatar: string;
  onSave: (name: string, avatarUrl: string) => void;
  onClose?: () => void;
  isFirstTime?: boolean;
  isDark?: boolean;
}

const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
];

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
  const [avatarUrl, setAvatarUrl] = useState(currentAvatar || PRESET_AVATARS[0]);
  const [customAvatarInput, setCustomAvatarInput] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [formError, setFormError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName(currentName || '');
      setAvatarUrl(currentAvatar || PRESET_AVATARS[0]);
      setShowCustomInput(false);
      setCustomAvatarInput('');
      setFormError('');
    }
  }, [isOpen, currentName, currentAvatar]);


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
          const maxDim = 400; 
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
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.5));
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  if (!isOpen) return null;


  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      setFormError('Selected image is too large. Please choose a photo under 20MB.');
      return;
    }

    try {
      setFormError('');
      const compressedBase64 = await compressImage(file);
      setAvatarUrl(compressedBase64);
    } catch (err) {
      console.error(err);
      setFormError('Failed to process image. Please try another photo.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim().replace(/\s+/g, ' ');
    const letterCount = (cleaned.match(/[a-zA-Z\u00C0-\u024F\u0900-\u097F\u0980-\u0DFF\u4E00-\u9FFF]/g) || []).length;
    if (cleaned.length < 3 || letterCount < 3) {
      setFormError('Name must be more than 2 letters (at least 3 letters).');
      return;
    }
    if (/^(visitor|member|guest|user)\s*[a-zA-Z0-9_-]*$/i.test(cleaned)) {
      setFormError('Please enter your real name instead of a generic label.');
      return;
    }
    setFormError('');
    onSave(cleaned, avatarUrl);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] backdrop-blur-xl animate-in fade-in duration-200 ${
        isDark ? 'bg-black/80' : 'bg-slate-900/35'
      }`}
    >
      <div
        className={`w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain liquid-glass-surface liquid-specular-rim rounded-[2.5rem] p-6.5 space-y-6 relative border ${
          isDark
            ? 'bg-[#0B101E]/95 text-white border-white/15 shadow-[0_25px_60px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.2)]'
            : 'bg-white/95 text-gray-900 border-gray-200/80 shadow-[0_24px_60px_rgba(15,23,42,0.18)]'
        }`}
      >
        {/* Glow effect */}
        <div
          className={`absolute top-[-20%] right-[-10%] w-56 h-56 rounded-full blur-[60px] pointer-events-none ${
            isDark ? 'bg-indigo-500/25' : 'bg-indigo-400/20'
          }`}
        ></div>
        <div
          className={`absolute bottom-[-20%] left-[-10%] w-48 h-48 rounded-full blur-[50px] pointer-events-none ${
            isDark ? 'bg-purple-500/20' : 'bg-purple-400/15'
          }`}
        ></div>

        <div className="text-center space-y-2 relative z-10">
          <div
            className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl mb-2 border shadow-inner ${
              isDark
                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-400/25'
                : 'bg-indigo-50 text-indigo-600 border-indigo-200/80'
            }`}
          >
            <Sparkles size={24} />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight">
            {isFirstTime ? 'Welcome to StudyVerse!' : 'Edit Profile'}
          </h2>
          <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
            {isFirstTime
              ? 'Enter your name (more than 2 letters) & photo to join and unlock Direct Chat.'
              : 'Update your username (more than 2 letters) and profile picture.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 relative z-10">
          {/* Main Avatar Preview + Gallery Upload Button */}
          <div className="flex flex-col items-center justify-center gap-3">
            <div className="relative group">
              <div
                className={`w-24 h-24 rounded-full overflow-hidden border-3 p-1 shadow-xl ${
                  isDark
                    ? 'border-indigo-400/60 bg-white/[0.04]'
                    : 'border-indigo-500/45 bg-indigo-50/70'
                }`}
              >
                <ImageWithFallback
                  src={avatarUrl}
                  alt="Avatar Preview"
                  fallbackText={name || 'User'}
                  className="w-full h-full rounded-full object-cover"
                />
              </div>
              
              {/* Camera Upload Trigger */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`absolute bottom-0 right-0 w-8 h-8 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-lg border-2 hover:scale-110 active:scale-95 transition-transform ${
                  isDark ? 'border-[#0B101E]' : 'border-white'
                }`}
                title="Choose from Gallery"
              >
                <Camera size={15} />
              </button>
            </div>

            {/* Hidden File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="absolute w-0 h-0 opacity-0 pointer-events-none" tabIndex={-1}
            />

            {/* Choose from Gallery Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all active:scale-95 shadow-sm ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.1] text-indigo-300 border-white/10'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border-indigo-200/80'
              }`}
            >
              <Upload size={14} /> Choose Photo from Gallery
            </button>
          </div>

          {/* Preset Avatars */}
          <div className="space-y-2">
            <label
              className={`text-[11px] font-bold uppercase tracking-wider block text-center ${
                isDark ? 'text-gray-400' : 'text-gray-500'
              }`}
            >
              Or Choose Preset Avatar
            </label>
            <div className="flex items-center justify-center gap-3 py-1">
              {PRESET_AVATARS.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => { setAvatarUrl(url); setShowCustomInput(false); }}
                  className={`relative rounded-full p-0.5 transition-all ${
                    avatarUrl === url && !showCustomInput
                      ? `ring-2 ring-indigo-500 ring-offset-2 scale-105 shadow-[0_0_12px_rgba(99,102,241,0.45)] ${
                          isDark ? 'ring-offset-[#0B101E]' : 'ring-offset-white'
                        }`
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <ImageWithFallback
                    src={url}
                    alt={`Avatar ${idx + 1}`}
                    className="w-10 h-10 rounded-full object-cover"
                    fallbackText={`A${idx}`}
                  />
                  {avatarUrl === url && !showCustomInput && (
                    <div className="absolute -bottom-1 -right-1 bg-indigo-500 text-white rounded-full p-0.5 shadow-sm">
                      <Check size={10} />
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Custom URL Input Toggle */}
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setShowCustomInput(!showCustomInput)}
                className={`text-xs hover:underline inline-flex items-center gap-1 font-semibold ${
                  isDark ? 'text-indigo-400' : 'text-indigo-600'
                }`}
              >
                <ImageIcon size={12} /> {showCustomInput ? 'Hide image URL' : 'Use Image Web URL'}
              </button>
              {showCustomInput && (
                <div className="mt-2">
                  <input
                    type="url"
                    placeholder="https://example.com/avatar.jpg"
                    value={customAvatarInput}
                    onChange={(e) => {
                      setCustomAvatarInput(e.target.value);
                      if (e.target.value) setAvatarUrl(e.target.value);
                    }}
                    className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 ${
                      isDark
                        ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                        : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                    }`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Name Input */}
          <div className="space-y-1.5 pt-1">
            <label
              className={`text-xs font-bold uppercase tracking-wider block ${
                isDark ? 'text-gray-400' : 'text-gray-600'
              }`}
            >
              Display Name
            </label>
            <div className="relative">
              <div
                className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${
                  isDark ? 'text-gray-400' : 'text-gray-500'
                }`}
              >
                <User size={18} />
              </div>
              <input
                type="text"
                required
                minLength={3}
                maxLength={60}
                placeholder="Enter your name (3+ letters, e.g. Somay)"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError('');
                }}
                className={`w-full border text-sm rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 transition-all font-semibold ${
                  isDark
                    ? 'bg-white/[0.06] border-white/15 text-white placeholder-gray-500'
                    : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400'
                }`}
              />
            </div>
            {formError && (
              <p
                className={`text-xs font-semibold rounded-xl px-3 py-2 border ${
                  isDark
                    ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                    : 'text-rose-700 bg-rose-50 border-rose-200'
                }`}
              >
                {formError}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-2">
            {!isFirstTime && onClose && (
              <button
                type="button"
                onClick={onClose}
                className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-colors border ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.1] text-gray-300 border-white/10'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-200'
                }`}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all transform active:scale-[0.98] liquid-specular-rim"
            >
              Save Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
