import React from 'react';
import {
  X,
  Sliders,
  Sparkles,
  Zap,
  RotateCcw,
  Layers,
  Droplets,
  Sun,
  ShieldCheck,
  Check,
  Eye
} from 'lucide-react';
import { GlassSettings, DEFAULT_GLASS_SETTINGS } from '../types';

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
  if (!isOpen) return null;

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

  const handleTogglePerformanceMode = () => {
    const nextMode = !settings.lowEndPerformanceMode;
    onUpdateSettings({
      ...settings,
      lowEndPerformanceMode: nextMode,
      blur: nextMode ? 4 : Math.max(settings.blur, 12),
    });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(10);
    }
  };

  const handleApplyPreset = (preset: {
    blur: number;
    opacity: number;
    specularIntensity: number;
    glowIntensity: number;
    lowEndPerformanceMode: boolean;
  }) => {
    onUpdateSettings({ ...preset });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(12);
    }
  };

  const handleReset = () => {
    onUpdateSettings({ ...DEFAULT_GLASS_SETTINGS });
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate([10, 20, 10]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end transition-opacity duration-300 select-none animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Liquid Glass and Blur Customizer"
    >
      {/* Semi-transparent backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in Panel from Right (or Bottom Sheet on Small Mobile) */}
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
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/30">
              <Sliders size={18} />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight">Liquid Glass Studio</h2>
              <p className="text-[11px] text-gray-400 font-medium">Customize optical blur & glass depth</p>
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
          
          {/* Live Interactive Glass Sample Card */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold tracking-widest uppercase opacity-60 px-1 flex items-center gap-1.5">
              <Eye size={12} className="text-indigo-400" /> Live Optical Preview
            </span>
            <div className="relative h-28 rounded-2xl overflow-hidden p-4 flex items-center justify-between border border-white/15 shadow-inner">
              {/* Vibrant Background Orbs for Testing Translucency */}
              <div className="absolute -top-4 -left-4 w-20 h-20 rounded-full bg-indigo-500/80 blur-md animate-pulse pointer-events-none" />
              <div className="absolute top-2 right-4 w-16 h-16 rounded-full bg-cyan-400/70 blur-md pointer-events-none" />
              <div className="absolute -bottom-4 left-1/3 w-24 h-24 rounded-full bg-purple-500/70 blur-md pointer-events-none" />

              {/* Floating Dynamic Liquid Glass Chip */}
              <div
                className="relative z-10 w-full rounded-xl p-3 flex items-center justify-between transition-all duration-150"
                style={{
                  backdropFilter: `blur(${settings.blur}px) saturate(160%)`,
                  WebkitBackdropFilter: `blur(${settings.blur}px) saturate(160%)`,
                  backgroundColor: isDark
                    ? `rgba(255, 255, 255, ${settings.opacity * 0.0018})`
                    : `rgba(255, 255, 255, ${settings.opacity * 0.008})`,
                  borderColor: isDark
                    ? `rgba(255, 255, 255, ${settings.specularIntensity * 0.0035})`
                    : `rgba(255, 255, 255, ${settings.specularIntensity * 0.008})`,
                  borderWidth: '1.5px',
                  boxShadow: `0 8px 24px rgba(0,0,0,0.35), inset 0 1px 2px rgba(255,255,255,${settings.specularIntensity * 0.006})`,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-500 to-cyan-400 flex items-center justify-center text-white shadow-sm">
                    <Droplets size={16} />
                  </div>
                  <div>
                    <span className="text-xs font-bold block leading-tight">Sample Capsule</span>
                    <span className="text-[10px] opacity-75 font-mono">
                      blur: {settings.blur}px | opacity: {settings.opacity}%
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  REAL-TIME
                </span>
              </div>
            </div>
          </div>

          {/* Low-End Phone Smooth 60FPS Mode Boost */}
          <div
            onClick={handleTogglePerformanceMode}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
              settings.lowEndPerformanceMode
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : isDark
                ? 'bg-white/[0.04] border-white/10 hover:border-white/20'
                : 'bg-white border-black/10 hover:border-indigo-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  settings.lowEndPerformanceMode
                    ? 'bg-emerald-500 text-black font-bold'
                    : 'bg-indigo-500/20 text-indigo-400'
                }`}
              >
                <Zap size={18} />
              </div>
              <div>
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  Low-End Phone 60FPS Boost
                  {settings.lowEndPerformanceMode && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/30 font-black">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="text-[10px] opacity-70 mt-0.5">
                  Lowers GPU blur load for zero lag on budget devices
                </div>
              </div>
            </div>
            <div
              className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 ${
                settings.lowEndPerformanceMode ? 'bg-emerald-500' : 'bg-gray-600'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.lowEndPerformanceMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </div>
          </div>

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
              onChange={(e) => handleBlurChange(parseInt(e.target.value, 10))}
              className="w-full accent-indigo-500 cursor-pointer h-1.5 rounded-lg bg-gray-700"
            />
            <div className="flex justify-between text-[10px] opacity-50 font-mono">
              <span>0px (Crisp/Speed)</span>
              <span>16px (Balanced)</span>
              <span>40px (Ultra Frosted)</span>
            </div>
          </div>

          {/* Glass Translucency / Opacity Slider */}
          <div className="space-y-2 p-4 rounded-2xl bg-white/[0.03] dark:bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold flex items-center gap-1.5">
                <Droplets size={14} className="text-indigo-400" />
                Glass Translucency & Density
              </label>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300">
                {settings.opacity}%
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="95"
              step="1"
              value={settings.opacity}
              onChange={(e) => handleOpacityChange(parseInt(e.target.value, 10))}
              className="w-full accent-indigo-500 cursor-pointer h-1.5 rounded-lg bg-gray-700"
            />
            <div className="flex justify-between text-[10px] opacity-50 font-mono">
              <span>10% (Ultra Clear)</span>
              <span>65% (Natural)</span>
              <span>95% (Dense Milky)</span>
            </div>
          </div>

          {/* Specular Edge & Reflection Intensity */}
          <div className="space-y-2 p-4 rounded-2xl bg-white/[0.03] dark:bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold flex items-center gap-1.5">
                <Sun size={14} className="text-amber-400" />
                Specular Light & Meniscus Shine
              </label>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300">
                {settings.specularIntensity}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={settings.specularIntensity}
              onChange={(e) => handleSpecularChange(parseInt(e.target.value, 10))}
              className="w-full accent-amber-400 cursor-pointer h-1.5 rounded-lg bg-gray-700"
            />
            <div className="flex justify-between text-[10px] opacity-50 font-mono">
              <span>0% (Matte)</span>
              <span>50% (Subtle)</span>
              <span>100% (High Polish)</span>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-2 pt-1">
            <span className="text-[10px] font-extrabold tracking-widest uppercase opacity-60 px-1 flex items-center gap-1.5">
              <Sparkles size={12} className="text-purple-400" /> One-Tap Presets
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  handleApplyPreset({
                    blur: 16,
                    opacity: 65,
                    specularIntensity: 80,
                    glowIntensity: 70,
                    lowEndPerformanceMode: false,
                  })
                }
                className="p-2.5 rounded-xl border border-white/10 hover:border-indigo-400 text-left bg-white/[0.03] hover:bg-white/[0.08] transition-all text-xs"
              >
                <div className="font-bold">Apple Liquid</div>
                <div className="text-[10px] opacity-60 mt-0.5">16px blur • 65% glass</div>
              </button>

              <button
                onClick={() =>
                  handleApplyPreset({
                    blur: 8,
                    opacity: 35,
                    specularIntensity: 90,
                    glowIntensity: 85,
                    lowEndPerformanceMode: false,
                  })
                }
                className="p-2.5 rounded-xl border border-white/10 hover:border-cyan-400 text-left bg-white/[0.03] hover:bg-white/[0.08] transition-all text-xs"
              >
                <div className="font-bold">Crystal Clear</div>
                <div className="text-[10px] opacity-60 mt-0.5">8px blur • 35% glass</div>
              </button>

              <button
                onClick={() =>
                  handleApplyPreset({
                    blur: 32,
                    opacity: 80,
                    specularIntensity: 70,
                    glowIntensity: 60,
                    lowEndPerformanceMode: false,
                  })
                }
                className="p-2.5 rounded-xl border border-white/10 hover:border-purple-400 text-left bg-white/[0.03] hover:bg-white/[0.08] transition-all text-xs"
              >
                <div className="font-bold">Deep Frosted Ice</div>
                <div className="text-[10px] opacity-60 mt-0.5">32px blur • 80% glass</div>
              </button>

              <button
                onClick={() =>
                  handleApplyPreset({
                    blur: 24,
                    opacity: 20,
                    specularIntensity: 100,
                    glowIntensity: 90,
                    lowEndPerformanceMode: false,
                  })
                }
                className="p-2.5 rounded-xl border border-cyan-400/40 text-left bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 transition-all text-xs col-span-2"
              >
                <div className="font-bold flex items-center gap-1">
                  Full of Glass Mode <Sparkles size={11} className="text-cyan-300" />
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">24px optical blur • 20% pure translucency • 100% specular gloss</div>
              </button>

              <button
                onClick={() =>
                  handleApplyPreset({
                    blur: 4,
                    opacity: 85,
                    specularIntensity: 50,
                    glowIntensity: 40,
                    lowEndPerformanceMode: true,
                  })
                }
                className="p-2.5 rounded-xl border border-emerald-400/40 text-left bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 transition-all text-xs"
              >
                <div className="font-bold flex items-center gap-1">
                  Budget 60FPS <Zap size={11} />
                </div>
                <div className="text-[10px] opacity-75 mt-0.5">4px blur • Zero Lag</div>
              </button>
            </div>
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-white/10 dark:border-white/10 shrink-0 flex items-center gap-2.5 bg-black/20">
          <button
            onClick={handleReset}
            className="flex-1 py-2.5 px-3 rounded-xl border border-white/15 hover:border-white/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-95"
          >
            <RotateCcw size={13} /> Reset Default
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/25 active:scale-95 transition-all"
          >
            <Check size={14} /> Done
          </button>
        </div>
      </div>
    </div>
  );
};
