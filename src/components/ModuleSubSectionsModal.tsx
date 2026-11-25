import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Layers, Sparkles, Zap, Bot, Book,
  PlaySquare, GraduationCap, Globe, Video, Film, Tv, Tag,
  Music, MessageCircle, HelpCircle, FolderOpen
} from 'lucide-react';
import { AppModule, AppRole, GlassSettings, SubSectionItem, ThemeId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { sanitizeUrl } from '../utils/security';
import { useSafeAreaOffsets } from '../utils/safeArea';

interface ModuleSubSectionsModalProps {
  module: AppModule | null;
  onClose: () => void;
  onOpenDirectChat?: (module: AppModule) => void;
  canUseDirectChat?: boolean;
  userRole?: AppRole;
  isDark: boolean;
  themeId?: ThemeId;
  glassSettings?: GlassSettings;
}

const getIconComponent = (iconName?: string) => {
  switch (iconName) {
    case 'Bot': return Bot;
    case 'Book': return Book;
    case 'PlaySquare': return PlaySquare;
    case 'GraduationCap': return GraduationCap;
    case 'Globe': return Globe;
    case 'Video': return Video;
    case 'Film': return Film;
    case 'Tv': return Tv;
    case 'Tag': return Tag;
    case 'Music': return Music;
    case 'MessageCircle': return MessageCircle;
    case 'Sparkles': return Sparkles;
    default: return HelpCircle;
  }
};

export const ModuleSubSectionsModal: React.FC<ModuleSubSectionsModalProps> = ({
  module,
  onClose,
  onOpenDirectChat,
  canUseDirectChat = false,
  userRole = 'user',
  isDark,
  themeId,
  glassSettings,
}) => {
  const { topSafePadding, bottomSafeOffset } = useSafeAreaOffsets(
    glassSettings?.navBarMode || 'auto'
  );

  // Lock background page scroll while Full-Screen Sub-Sections view is open, and restore on unmount
  useEffect(() => {
    if (!module) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [module, onClose]);

  // DOOMLOADING: If no module is clicked, return null immediately (0 DOM nodes, 0 sub-section images loaded in RAM)
  if (!module || typeof document === 'undefined') return null;

  const rawSubSections: SubSectionItem[] = Array.isArray(module.subSections) ? module.subSections : [];
  const isFullOfGlass = themeId === 'full-of-glass';
  const isChatModule =
    module.id === 1 ||
    module.iconName === 'MessageCircle' ||
    module.name.toLowerCase().includes('direct chat');
  const subSections =
    userRole === 'user'
      ? rawSubSections.filter((sub) => sub.normalUserVisible === true)
      : rawSubSections;
  const ModuleIcon = getIconComponent(module.iconName);

  const getFullScreenBgClass = () => {
    switch (themeId) {
      case 'liquid-light':
        return 'bg-gradient-to-b from-[#F0F4F8] via-[#F8FAFC] to-[#EEF2F6] text-gray-900';
      case 'cyber-neon':
        return 'bg-gradient-to-b from-[#02100D] via-[#041B15] to-[#02100D] text-white';
      case 'sunset-rose':
        return 'bg-gradient-to-b from-[#140614] via-[#1E091E] to-[#120512] text-white';
      case 'midnight-oled':
        return 'bg-[#000000] text-white';
      case 'cosmic-purple':
        return 'bg-gradient-to-b from-[#0D041A] via-[#150729] to-[#0B0317] text-white';
      default:
        return 'bg-gradient-to-b from-[#070913] via-[#0B101E] to-[#070913] text-white';
    }
  };

  const fullScreenContent = (
    <div
      className={`fixed inset-0 z-[100] overflow-y-auto overflow-x-hidden overscroll-y-contain ${getFullScreenBgClass()}`}
      style={{ WebkitOverflowScrolling: 'touch' }}
      role="dialog"
      aria-modal="true"
      aria-label={`${module.name.replace(/\n/g, ' ')} Sub-Sections`}
    >
      {/* Sticky Full-Screen Top Bar with Status-Bar Safe-Area Padding */}
      <div
        style={{ paddingTop: topSafePadding }}
        className={`sticky top-0 z-30 w-full border-b backdrop-blur-md transition-colors ${
          isDark
            ? 'bg-[#070913]/85 border-white/10'
            : 'bg-[#F0F4F8]/90 border-gray-200/80'
        }`}
      >
        <div className="max-w-xl mx-auto w-full px-5 pb-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-extrabold spring-interactive liquid-glass-surface liquid-specular-rim cursor-pointer ${
              isDark
                ? 'bg-[#16203D]/90 hover:bg-[#1E2B52] text-white border border-white/15 shadow-[0_6px_16px_rgba(0,0,0,0.4)]'
                : 'bg-white hover:bg-gray-50 text-gray-900 border border-gray-200/90 shadow-sm'
            }`}
          >
            <ArrowLeft size={16} />
            <span>Back to Home</span>
          </button>

          <span className={`min-h-[40px] text-xs font-bold flex items-center gap-1.5 px-3.5 py-2 rounded-2xl liquid-glass-surface tabular-nums ${
            isDark
              ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-400/30'
              : 'bg-indigo-50 text-indigo-600 border border-indigo-200/80'
          }`}>
            <Layers size={14} className="text-indigo-400" />
            Sub-Sections ({subSections.length})
          </span>
        </div>
      </div>

      {/* Scrollable Main Container with Dynamic Navigation-Bar Safe-Area Bottom Clearance */}
      <div
        className="max-w-xl mx-auto w-full px-5 pt-5 space-y-6 relative z-10"
        style={{ paddingBottom: `calc(${bottomSafeOffset} + 48px)` }}
      >
        {/* Module Header Card (No Main Module Link when sub-sections exist — links are controlled strictly by sub-sections) */}
        <div className={`relative overflow-hidden rounded-[2rem] p-5 liquid-glass-surface liquid-specular-rim ${
          isFullOfGlass
            ? 'bg-gradient-to-br from-white/[0.15] via-cyan-300/[0.06] to-white/[0.04] border border-white/45 shadow-[0_22px_54px_rgba(6,182,212,0.22),inset_0_2px_3px_rgba(255,255,255,0.6)]'
            : isDark
            ? 'bg-gradient-to-br from-[#16203D]/88 via-[#0E1529]/85 to-[#0B1020]/92 border border-white/[0.16] shadow-[0_20px_48px_rgba(0,0,0,0.52),inset_0_1.5px_2.5px_rgba(255,255,255,0.26)]'
            : 'bg-gradient-to-br from-white/95 via-indigo-50/45 to-white/90 border border-white shadow-[0_18px_42px_rgba(99,102,241,0.12),inset_0_2px_3px_rgba(255,255,255,1)]'
        }`}>
          <div
            className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent pointer-events-none z-10"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center gap-4">
            {module.imageUrl ? (
              <div className="relative w-16 h-16 rounded-2xl p-[1.5px] shrink-0 shadow-[0_10px_22px_rgba(0,0,0,0.28)]">
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/85 via-white/30 to-white/10 pointer-events-none" />
                <div className="relative w-full h-full rounded-[14px] overflow-hidden bg-black/15">
                  <ImageWithFallback
                    src={module.imageUrl}
                    alt={module.name}
                    fallbackText={module.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                </div>
              </div>
            ) : (
              <div className="relative w-16 h-16 rounded-2xl p-[1.5px] shrink-0 shadow-[0_10px_22px_rgba(0,0,0,0.28)]">
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/85 via-white/30 to-white/10 pointer-events-none" />
                <div className={`relative w-full h-full rounded-[14px] flex items-center justify-center ${module.iconBg || 'bg-indigo-600 text-white'}`}>
                  <ModuleIcon size={26} strokeWidth={1.9} />
                </div>
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-2.5 py-0.5 rounded-lg text-[9px] font-extrabold tracking-wider text-white shadow-sm ${module.tagBg || 'bg-indigo-600'}`}>
                  {module.tag}
                </span>
              </div>
              <h1 className={`font-extrabold text-lg leading-tight tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
                {module.name.replace(/\n/g, ' ')}
              </h1>
              <p className={`text-xs mt-1 line-clamp-2 ${isDark ? 'text-gray-300/85' : 'text-gray-600'}`}>
                {module.desc.replace(/\n/g, ' ')}
              </p>
            </div>
          </div>
        </div>

        {/* Sub-Sections Section Header (Identical to Homepage Modules Grid Header) */}
        <div>
          <div className="flex items-center justify-between mb-4 px-1">
            <h2 className="text-xs font-extrabold tracking-[0.16em] uppercase text-gray-400 dark:text-gray-300/80">
              All Sub-Sections
            </h2>
            <span className={`text-xs font-bold flex items-center gap-1 px-3 py-1 rounded-full liquid-glass-surface ${
              isDark
                ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 shadow-[0_4px_12px_rgba(99,102,241,0.2)]'
                : 'bg-indigo-50 text-indigo-600 border border-indigo-200/80 shadow-xs'
            }`}>
              Active ({subSections.length}) <Zap size={13} className="fill-current text-amber-400" />
            </span>
          </div>

          {subSections.length === 0 ? (
            <div className={`rounded-[2rem] p-8 text-center border border-dashed liquid-glass-surface ${
              isDark
                ? 'bg-[#121A30]/60 border-white/15 text-gray-300'
                : 'bg-white/80 border-gray-200 text-gray-600'
            }`}>
              <div className={`w-14 h-14 rounded-2xl mx-auto mb-3.5 flex items-center justify-center ${
                isDark ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/25' : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
              }`}>
                <FolderOpen size={26} />
              </div>
              <h3 className={`text-sm font-extrabold mb-1 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                {userRole === 'user' && rawSubSections.length > 0
                  ? 'No Sub-Sections Unlocked Yet'
                  : '0 Sub-Sections Added Yet'}
              </h3>
              <p className="text-xs opacity-75 max-w-xs mx-auto leading-relaxed">
                {userRole === 'user' && rawSubSections.length > 0 ? (
                  <>
                    Only Owner-selected sub-sections appear for Normal Users. Ask the Owner to unlock items in{' '}
                    <span className="font-bold">{module.name.replace(/\n/g, ' ')}</span> or upgrade your account to VIP.
                  </>
                ) : (
                  <>
                    You can add sub-sections, custom photos, tags, and links for{' '}
                    <span className="font-bold">{module.name.replace(/\n/g, ' ')}</span> from the Admin Panel.
                  </>
                )}
              </p>
            </div>
          ) : (
            /* Sub-Section Items Grid — Identical Card Design to Homepage Modules */
            <div className="grid grid-cols-2 gap-3.5">
              {subSections.map((sub) => {
                const SubIcon = getIconComponent(sub.iconName || module.iconName);

                const innerContent = (
                  <>
                    {/* Top Crystalline Specular Highlight Line */}
                    <div
                      className="absolute top-0 inset-x-5 h-[1px] bg-gradient-to-r from-transparent via-white/65 to-transparent pointer-events-none z-10"
                      aria-hidden="true"
                    />
                    {/* Subtle Corner Refractive Glow */}
                    <div
                      className="absolute -top-10 -right-10 w-28 h-28 rounded-full pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity duration-300"
                      style={{
                        background: isDark
                          ? 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, transparent 70%)'
                          : 'radial-gradient(circle, rgba(99, 102, 241, 0.14) 0%, transparent 70%)',
                      }}
                      aria-hidden="true"
                    />

                    <div className="flex items-start justify-between mb-3.5 relative z-10">
                      {sub.imageUrl ? (
                        <div className="relative w-14 h-14 rounded-2xl p-[1.5px] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 shadow-[0_10px_22px_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.16)]">
                          {/* Crystalline Glass Outer Bezel Rim */}
                          <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/85 via-white/30 to-white/10 dark:from-white/55 dark:via-white/15 dark:to-white/5 pointer-events-none" />
                          {/* Photo inner container */}
                          <div className="relative w-full h-full rounded-[14px] overflow-hidden bg-black/10">
                            <ImageWithFallback
                              src={sub.imageUrl}
                              alt={sub.name}
                              fallbackText={sub.name}
                              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                            />
                            <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                          </div>
                        </div>
                      ) : (
                        <div className="relative w-14 h-14 rounded-2xl p-[1.5px] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 shadow-[0_10px_22px_rgba(0,0,0,0.28)]">
                          <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/85 via-white/30 to-white/10 dark:from-white/55 dark:via-white/15 dark:to-white/5 pointer-events-none" />
                          <div className={`relative w-full h-full rounded-[14px] flex items-center justify-center ${sub.iconBg || module.iconBg || 'bg-indigo-500 text-white'} shadow-[inset_0_2px_4px_rgba(255,255,255,0.45)]`}>
                            <SubIcon size={24} strokeWidth={1.9} />
                            <div className="absolute top-0 inset-x-0 h-1/2 rounded-t-[14px] bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                          </div>
                        </div>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-lg text-[9px] font-extrabold tracking-wider text-white shadow-[0_4px_10px_rgba(0,0,0,0.25),inset_0_1px_1px_rgba(255,255,255,0.45)] liquid-specular-rim ${sub.tagBg || module.tagBg || 'bg-indigo-600'}`}>
                        {sub.tag || 'SUB'}
                      </span>
                    </div>

                    <h3 className={`font-extrabold text-[15px] mb-1 leading-snug tracking-tight relative z-10 transition-colors ${
                      isDark ? 'text-white group-hover:text-cyan-200' : 'text-gray-900 group-hover:text-indigo-600'
                    }`}>
                      {sub.name.split('\n').map((line, i) => (
                        <React.Fragment key={i}>
                          {line}
                          {i < sub.name.split('\n').length - 1 && <br />}
                        </React.Fragment>
                      ))}
                    </h3>

                    <p className={`text-[11.5px] font-medium leading-relaxed line-clamp-2 relative z-10 ${
                      isDark ? 'text-gray-300/85' : 'text-gray-600'
                    }`}>
                      {sub.desc.split('\n').map((line, i) => (
                        <React.Fragment key={i}>
                          {line}
                          {i < sub.desc.split('\n').length - 1 && <br />}
                        </React.Fragment>
                      ))}
                    </p>
                  </>
                );

                const cardClassName = `w-full text-left group block p-4 rounded-[1.75rem] relative overflow-hidden hover:-translate-y-1 spring-interactive liquid-glass-surface liquid-specular-rim ${
                  isFullOfGlass
                    ? 'bg-gradient-to-br from-white/[0.14] via-white/[0.07] to-cyan-300/[0.04] border border-white/40 hover:border-cyan-300/70 hover:bg-white/[0.18] shadow-[0_14px_34px_rgba(0,0,0,0.38),inset_0_1.5px_2.5px_rgba(255,255,255,0.5)]'
                    : isDark
                    ? 'bg-gradient-to-br from-[#16203D]/82 via-[#0F172C]/80 to-[#0B1120]/86 border border-white/[0.15] hover:border-indigo-400/55 hover:from-[#1B274B]/90 hover:to-[#111932]/90 shadow-[0_14px_34px_rgba(0,0,0,0.46),inset_0_1.5px_2px_rgba(255,255,255,0.22)]'
                    : 'bg-gradient-to-br from-white/92 via-white/82 to-indigo-50/50 border border-white hover:border-indigo-300/80 hover:bg-white/95 shadow-[0_14px_32px_rgba(99,102,241,0.10),inset_0_2px_3px_rgba(255,255,255,1)]'
                }`;

                if (!sub.url && isChatModule) {
                  if (!canUseDirectChat) return null;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDirectChat?.(module);
                      }}
                      className={cardClassName}
                    >
                      {innerContent}
                    </button>
                  );
                }

                const safeSubHref = sanitizeUrl(sub.url);
                return (
                  <a
                    key={sub.id}
                    href={safeSubHref || '#'}
                    target={safeSubHref ? '_blank' : undefined}
                    rel={safeSubHref ? 'noopener noreferrer' : undefined}
                    onClick={!safeSubHref ? (e) => e.preventDefault() : undefined}
                    className={cardClassName}
                  >
                    {innerContent}
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Portal directly to document.body so no parent transform or max-width container ever clips full-screen or breaks scrolling
  return createPortal(fullScreenContent, document.body);
};
