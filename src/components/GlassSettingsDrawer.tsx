import React, { useState } from 'react';
import {
  X,
  Sliders,
  Sparkles,
  Zap,
  RotateCcw,
  RotateCw,
  Layers,
  Droplets,
  Check,
  Eye,
  Trash2,
  Shield,
  Activity,
  Smartphone
} from 'lucide-react';
import { GlassSettings, DEFAULT_GLASS_SETTINGS, NavBarMode } from '../types';
import { setDoomLoadingActive, purgeHeavyCache } from '../utils/dynamicCache';

interface GlassSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GlassSettings;
  onUpdateSettings: (newSettings: GlassSettings) => void;
  isDark: boolean;
}

export const GlassSettingsDrawer: React.FC<GlassSettingsDrawerProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  isDark,
}) => {
  const [purgeFeedback, setPurgeFeedback] = useState(false);

  if (!isOpen) return null;

  const isUltraLite = Boolean(settings.lowEndPerformanceMode);

  const handleSelectMode = (ultraLite: boolean) => {
    setDoomLoadingActive(ultraLite);
    if (ultraLite) {
      purgeHeavyCache();
    }
    onUpdateSettings({
      ...settings,
      lowEndPerformanceMode: ultraLite,
      doomLoadingEnabled: ultraLite,
      blur: ultraLite ? 0 : settings.blur === 0 ? 16 : settings.blur,
    });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(ultraLite ? [12, 20] : 10);
    }
  };

  const handleBlurChange = (val: number) => {
    onUpdateSettings({ ...settings, blur: val });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(4);
    }
  };

  const handleOpacityChange = (val: number) => {
    onUpdateSettings({ ...settings, opacity: val });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(4);
    }
  };

  const handleSpecularChange = (val: number) => {
    onUpdateSettings({ ...settings, specularIntensity: val });
  };

  const handleGlowChange = (val: number) => {
    onUpdateSettings({ ...settings, glowIntensity: val });
  };

  const handlePurgeMemory = () => {
    purgeHeavyCache();
    setPurgeFeedback(true);
    setTimeout(() => setPurgeFeedback(false), 2000);
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(15);
    }
  };

  const handleApplyPreset = (preset: {
    blur: number;
    opacity: number;
    specularIntensity: number;
    glowIntensity: number;
    lowEndPerformanceMode: boolean;
    doomLoadingEnabled?: boolean;
  }) => {
    setDoomLoadingActive(preset.lowEndPerformanceMode);
    if (preset.lowEndPerformanceMode) {
      purgeHeavyCache();
    }
    onUpdateSettings({ ...preset });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(12);
    }
  };

  const handleReset = () => {
    setDoomLoadingActive(false);
    onUpdateSettings({ ...DEFAULT_GLASS_SETTINGS });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate([10, 20, 10]);
    }
  };

  const handleNavBarModeChange = (mode: NavBarMode) => {
    onUpdateSettings({ ...settings, navBarMode: mode });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(mode === 'island-swipe' ? 8 : [6, 12]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end transition-opacity duration-300 select-none animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Liquid Glass and Performance Settings"
    >
      {/* Semi-transparent backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in Panel from Right */}
      <div
        className={`relative z-10 w-full sm:max-w-md h-full max-h-screen flex flex-col overflow-hidden shadow-2xl transition-transform duration-300 transform-gpu animate-in slide-in-from-right-full ${
          isDark
            ? 'bg-[#0B1020]/95 text-white border-l border-white/10'
            : 'bg-[#F8FAFC]/95 text-gray-900 border-l border-black/10'
        } backdrop-blur-2xl`}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md ${
              isUltraLite ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-gradient-to-tr from-indigo-500 to-purple-600 shadow-indigo-500/30'
            }`}>
              {isUltraLite ? <Zap size={18} /> : <Sliders size={18} />}
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2">
                Engine & Optics Studio
                {isUltraLite && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-black">
                    LITE MODE
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-gray-400 font-medium">Switch between Liquid Glass & Ultra-Lite Phone Mode</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 overscroll-contain">
          
          {/* PRIMARY MODE SELECTOR: LIQUID GLASS vs ULTRA-LITE LOW-END */}
          <div className="space-y-2">
            <span className="text-[10px] font-extrabold tracking-widest uppercase opacity-60 px-1 flex items-center gap-1.5">
              <Activity size={12} className="text-indigo-400" /> System Architecture Mode
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {/* Option 1: Liquid Glass Full Mode */}
              <button
                type="button"
                onClick={() => handleSelectMode(false)}
                className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden ${
                  !isUltraLite
                    ? isDark
                      ? 'bg-indigo-600/20 border-indigo-400 shadow-[0_0_20px_rgba(99,102,241,0.25)]'
                      : 'bg-indigo-50 border-indigo-500 shadow-[0_4px_16px_rgba(99,102,241,0.15)]'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10 hover:border-white/20'
                    : 'bg-white border-black/10 hover:border-black/20'
                }`}
              >
                {!isUltraLite && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
                )}
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-400 to-indigo-500 flex items-center justify-center text-white mb-2 shadow-sm">
                  <Droplets size={16} />
                </div>
                <div className="font-extrabold text-xs">💧 Flagship Liquid Glass</div>
                <div className="text-[10px] opacity-70 mt-1 leading-snug">
                  Full realistic refraction, shaders, 3D parallax & caustic optics.
                </div>
                {!isUltraLite && (
                  <div className="mt-2 text-[9px] font-black text-indigo-400 uppercase tracking-wider flex items-center gap-1">
                    <Check size={11} /> CURRENT ACTIVE
                  </div>
                )}
              </button>

              {/* Option 2: Ultra-Lite Low-End Phone Mode (Degraded + Doomloading) */}
              <button
                type="button"
                onClick={() => handleSelectMode(true)}
                className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden ${
                  isUltraLite
                    ? 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10 hover:border-emerald-500/40'
                    : 'bg-white border-black/10 hover:border-emerald-500/40'
                }`}
              >
                {isUltraLite && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                <div className="w-8 h-8 rounded-xl bg-emerald-500 text-black flex items-center justify-center mb-2 font-black shadow-sm">
                  <Zap size={16} />
                </div>
                <div className="font-extrabold text-xs text-emerald-400">⚡ Ultra-Lite Phone</div>
                <div className="text-[10px] opacity-70 mt-1 leading-snug">
                  Zero GPU blur strain, 120 FPS high-contrast matte surfaces.
                </div>
                {isUltraLite && (
                  <div className="mt-2 text-[9px] font-black text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                    <Check size={11} /> CURRENT ACTIVE
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* DOOMLOADING STATUS & ENGINE EXPLANATION */}
          <div className={`p-4 rounded-2xl border transition-all ${
            isUltraLite
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-white/[0.03] border-white/10'
          }`}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Shield size={16} className={isUltraLite ? 'text-emerald-400' : 'text-gray-400'} />
                <span className="text-xs font-bold">
                  Doomloading & Memory Isolation
                </span>
              </div>
              <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                isUltraLite
                  ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-400/40'
                  : 'bg-gray-500/20 text-gray-400'
              }`}>
                {isUltraLite ? 'ARMED & ACTIVE' : 'IDLE (FULL MODE)'}
              </span>
            </div>

            <p className="text-[11px] opacity-75 mt-2 leading-relaxed">
              {isUltraLite
                ? '⚡ Doomloading is ACTIVE: Heavy DOM nodes (floating blurred orbs, WebGL canvas, and SVG turbulence filters) are completely unmounted. Heavy images and large JSON cache entries are blocked from phone RAM.'
                : 'In Liquid Glass mode, heavy shaders and ambient refraction orbs are loaded for maximum visual realism.'}
            </p>

            {isUltraLite && (
              <div className="mt-3 pt-2.5 border-t border-emerald-500/20 flex items-center justify-between">
                <span className="text-[10px] text-emerald-300 font-medium">
                  Phone RAM saved: ~65MB | GPU: 0% fillrate
                </span>
                <button
                  type="button"
                  onClick={handlePurgeMemory}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[10px] font-bold border border-emerald-400/30 flex items-center gap-1 active:scale-95 transition-all"
                >
                  <Trash2 size={11} />
                  {purgeFeedback ? 'Flushed!' : 'Purge Cache'}
                </button>
              </div>
            )}
          </div>

          {/* LIVE OPTICAL SAMPLE PREVIEW */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold tracking-widest uppercase opacity-60 px-1 flex items-center gap-1.5">
              <Eye size={12} className="text-indigo-400" /> Live Optical Sample
            </span>
            <div className={`relative h-24 rounded-2xl overflow-hidden p-4 flex items-center justify-between border ${
              isUltraLite
                ? isDark
                  ? 'bg-[#0E1322] border-white/20'
                  : 'bg-slate-100 border-slate-300'
                : 'border-white/15 shadow-inner'
            }`}>
              {!isUltraLite && (
                <>
                  <div className="absolute -top-4 -left-4 w-20 h-20 rounded-full bg-indigo-500/80 blur-md pointer-events-none" />
                  <div className="absolute top-2 right-4 w-16 h-16 rounded-full bg-cyan-400/70 blur-md pointer-events-none" />
                </>
              )}

              <div
                className={`relative z-10 w-full rounded-xl p-3 flex items-center justify-between transition-all duration-150 ${
                  isUltraLite
                    ? isDark
                      ? 'bg-[#141A2E] border border-white/20 shadow-none'
                      : 'bg-white border border-slate-200 shadow-sm'
                    : ''
                }`}
                style={!isUltraLite ? {
                  backdropFilter: `blur(${settings.blur}px) saturate(160%)`,
                  WebkitBackdropFilter: `blur(${settings.blur}px) saturate(160%)`,
                  backgroundColor: isDark
                    ? `rgba(255, 255, 255, ${settings.opacity * 0.0018})`
                    : `rgba(255, 255, 255, ${settings.opacity * 0.008})`,
                  borderColor: isDark
                    ? `rgba(255, 255, 255, ${settings.specularIntensity * 0.0035})`
                    : `rgba(255, 255, 255, ${settings.specularIntensity * 0.008})`,
                  borderWidth: '1.5px',
                  boxShadow: `0 8px 24px rgba(0,0,0,0.35)`,
                } : undefined}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shadow-sm ${
                    isUltraLite ? 'bg-emerald-500 text-black font-bold' : 'bg-gradient-to-tr from-indigo-500 to-cyan-400 text-white'
                  }`}>
                    {isUltraLite ? <Zap size={16} /> : <Droplets size={16} />}
                  </div>
                  <div>
                    <span className="text-xs font-bold block leading-tight">
                      {isUltraLite ? 'Ultra-Lite Solid Card' : 'Liquid Glass Capsule'}
                    </span>
                    <span className="text-[10px] opacity-75 font-mono">
                      {isUltraLite ? 'blur: 0px (GPU freed)' : `blur: ${settings.blur}px | opacity: ${settings.opacity}%`}
                    </span>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                  isUltraLite ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/30'
                }`}>
                  {isUltraLite ? 'ZERO-LAG' : 'REFRACTIVE'}
                </span>
              </div>
            </div>
          </div>

          {/* SLIDERS (Only relevant when not locked in Ultra-Lite mode) */}
          {!isUltraLite && (
            <>
              {/* Blur Strength Slider */}
              <div className="space-y-2 p-4 rounded-2xl bg-white/[0.03] dark:bg-white/[0.03] border border-white/10">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold flex items-center gap-1.5">
                    <Layers size={14} className="text-cyan-400" />
                    Backdrop Blur Strength
                  </label>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300">
                    {settings.blur}px
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="40"
                  step="1"
                  value={settings.blur}
                  onChange={(e) => handleBlurChange(Number(e.target.value))}
                  className="w-full accent-indigo-500 h-1.5 bg-gray-700/60 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[10px] opacity-50 font-mono">
                  <span>0px (Solid)</span>
                  <span>16px (Apple)</span>
                  <span>40px (Heavy)</span>
                </div>
              </div>

              {/* Glass Opacity Slider */}
              <div className="space-y-2 p-4 rounded-2xl bg-white/[0.03] dark:bg-white/[0.03] border border-white/10">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold flex items-center gap-1.5">
                    <Droplets size={14} className="text-indigo-400" />
                    Glass Opacity Density
                  </label>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300">
                    {settings.opacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="95"
                  step="5"
                  value={settings.opacity}
                  onChange={(e) => handleOpacityChange(Number(e.target.value))}
                  className="w-full accent-indigo-500 h-1.5 bg-gray-700/60 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[10px] opacity-50 font-mono">
                  <span>10% (Clear)</span>
                  <span>50% (Standard)</span>
                  <span>95% (Dense)</span>
                </div>
              </div>

              {/* Specular Rim Light Slider */}
              <div className="space-y-2 p-4 rounded-2xl bg-white/[0.03] dark:bg-white/[0.03] border border-white/10">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold flex items-center gap-1.5">
                    <Sparkles size={14} className="text-amber-400" />
                    Specular Edge Reflection
                  </label>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300">
                    {settings.specularIntensity}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={settings.specularIntensity}
                  onChange={(e) => handleSpecularChange(Number(e.target.value))}
                  className="w-full accent-amber-500 h-1.5 bg-gray-700/60 rounded-lg cursor-pointer"
                />
              </div>
            </>
          )}

          {/* Phone Navigation Bar Clearance (Island Swipe vs 3-Button) */}
          <div className="space-y-2 pt-2 border-t border-white/10 dark:border-white/10">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold tracking-widest uppercase opacity-60 flex items-center gap-1.5">
                <Smartphone size={12} className="text-cyan-400" /> Phone Navigation Clearance
              </span>
              <span className="text-[9px] font-mono text-cyan-400">
                {(settings.navBarMode || 'auto') === 'island-swipe'
                  ? 'Island Swipe (20px)'
                  : (settings.navBarMode || 'auto') === 'three-button'
                  ? '3-Button Bar (56px)'
                  : 'Auto-Detect'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {/* Island Swipe (Gesture pill) - Decreased Gap */}
              <button
                type="button"
                onClick={() => handleNavBarModeChange('island-swipe')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  settings.navBarMode === 'island-swipe'
                    ? 'bg-indigo-500/25 border-indigo-400 shadow-sm text-indigo-300'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10 hover:border-indigo-400/40 text-gray-400'
                    : 'bg-white border-black/10 hover:border-indigo-400/40 text-gray-600'
                }`}
              >
                <div className="text-[11px] font-bold flex items-center gap-1">
                  📱 Island Swipe
                </div>
                <div className="text-[9px] opacity-75 mt-0.5 leading-tight">
                  Decreased gap (20px) above swipe pill
                </div>
              </button>

              {/* 3-Button Nav Bar - Safe clearance */}
              <button
                type="button"
                onClick={() => handleNavBarModeChange('three-button')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  settings.navBarMode === 'three-button'
                    ? 'bg-purple-500/25 border-purple-400 shadow-sm text-purple-300'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10 hover:border-purple-400/40 text-gray-400'
                    : 'bg-white border-black/10 hover:border-purple-400/40 text-gray-600'
                }`}
              >
                <div className="text-[11px] font-bold flex items-center gap-1">
                  🔲 3-Button
                </div>
                <div className="text-[9px] opacity-75 mt-0.5 leading-tight">
                  56px clearance: never overlays buttons
                </div>
              </button>

              {/* Auto Detect */}
              <button
                type="button"
                onClick={() => handleNavBarModeChange('auto')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  (settings.navBarMode || 'auto') === 'auto'
                    ? 'bg-cyan-500/20 border-cyan-400 shadow-sm text-cyan-300'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10 hover:border-cyan-400/40 text-gray-400'
                    : 'bg-white border-black/10 hover:border-cyan-400/40 text-gray-600'
                }`}
              >
                <div className="text-[11px] font-bold flex items-center gap-1">
                  ⚡ Auto
                </div>
                <div className="text-[9px] opacity-75 mt-0.5 leading-tight">
                  Smart dynamic safe-area inset
                </div>
              </button>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-2 pt-1">
            <span className="text-[10px] font-extrabold tracking-widest uppercase opacity-60 px-1 flex items-center gap-1.5">
              <Sparkles size={12} className="text-purple-400" /> One-Tap Presets
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  handleApplyPreset({
                    blur: 16,
                    opacity: 65,
                    specularIntensity: 80,
                    glowIntensity: 70,
                    lowEndPerformanceMode: false,
                    doomLoadingEnabled: false,
                  })
                }
                className="p-2.5 rounded-xl border border-white/10 hover:border-indigo-400 text-left bg-white/[0.03] hover:bg-white/[0.08] transition-all text-xs"
              >
                <div className="font-bold">Apple Liquid Glass</div>
                <div className="text-[10px] opacity-60 mt-0.5">16px blur • 65% glass</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleApplyPreset({
                    blur: 0,
                    opacity: 95,
                    specularIntensity: 20,
                    glowIntensity: 20,
                    lowEndPerformanceMode: true,
                    doomLoadingEnabled: true,
                  })
                }
                className="p-2.5 rounded-xl border border-emerald-400/40 text-left bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 transition-all text-xs"
              >
                <div className="font-bold flex items-center gap-1">
                  ⚡ Budget 60FPS <Zap size={11} />
                </div>
                <div className="text-[10px] opacity-75 mt-0.5">Doomloading • Zero Lag</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleApplyPreset({
                    blur: 8,
                    opacity: 35,
                    specularIntensity: 90,
                    glowIntensity: 85,
                    lowEndPerformanceMode: false,
                    doomLoadingEnabled: false,
                  })
                }
                className="p-2.5 rounded-xl border border-white/10 hover:border-cyan-400 text-left bg-white/[0.03] hover:bg-white/[0.08] transition-all text-xs"
              >
                <div className="font-bold">Crystal Clear</div>
                <div className="text-[10px] opacity-60 mt-0.5">8px blur • 35% glass</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleApplyPreset({
                    blur: 24,
                    opacity: 20,
                    specularIntensity: 100,
                    glowIntensity: 90,
                    lowEndPerformanceMode: false,
                    doomLoadingEnabled: false,
                  })
                }
                className="p-2.5 rounded-xl border border-cyan-400/40 text-left bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 transition-all text-xs"
              >
                <div className="font-bold flex items-center gap-1">
                  Full of Glass <Sparkles size={11} className="text-cyan-300" />
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">24px blur • 100% gloss</div>
              </button>
            </div>
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom,16px))] border-t border-white/10 dark:border-white/10 shrink-0 flex items-center gap-2 bg-black/20">
          <button
            type="button"
            onClick={handleReset}
            className="flex-1 py-2.5 px-2 rounded-xl border border-white/15 hover:border-white/30 text-xs font-bold flex items-center justify-center gap-1 transition-colors active:scale-95"
          >
            <RotateCcw size={13} /> Reset
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                if ('navigator' in window && navigator.vibrate) {
                  navigator.vibrate(25);
                }
                window.location.reload();
              }
            }}
            className="flex-1 py-2.5 px-2 rounded-xl border border-indigo-400/30 hover:border-indigo-400 text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 text-xs font-bold flex items-center justify-center gap-1 transition-colors active:scale-95"
          >
            <RotateCw size={13} /> Refresh Site
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow-md shadow-indigo-500/25 active:scale-95 transition-all"
          >
            <Check size={14} /> Done
          </button>
        </div>
      </div>
    </div>
  );
};
