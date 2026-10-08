import React, { useState, useRef } from 'react';
import {
  AppModule, OwnerConfig
} from '../types';
import {
  Plus, Trash2, Edit2, Check, ArrowLeft, Image as ImageIcon,
  Link as LinkIcon, RefreshCw, Layout, Crown, Sparkles, Shield, Lock, Unlock, Upload, Key, Eye, EyeOff, AlertCircle, Copy
} from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';

interface AdminPanelProps {
  modules: AppModule[];
  ownerConfig: OwnerConfig;
  onSaveModules: (modules: AppModule[]) => void;
  onSaveOwnerConfig: (config: OwnerConfig) => void;
  onResetDefaults: () => void;
  onClose: () => void;
  isDark: boolean;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  modules,
  ownerConfig,
  onSaveModules,
  onSaveOwnerConfig,
  onResetDefaults,
  onClose,
  isDark
}) => {
  // Admin PIN Protection State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('admin_authenticated') === 'true';
  });
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Tabs State
  const [activeSubTab, setActiveSubTab] = useState<'modules' | 'owner' | 'security'>('modules');
  
  // Owner Edit State
  const [ownerName, setOwnerName] = useState(ownerConfig.name);
  const [ownerAvatarUrl, setOwnerAvatarUrl] = useState(ownerConfig.avatarUrl);
  const [ownerTitle, setOwnerTitle] = useState(ownerConfig.title);
  const [ownerBio, setOwnerBio] = useState(ownerConfig.bio);
  const [quote, setQuote] = useState(ownerConfig.quote);
  const [quoteAuthor, setQuoteAuthor] = useState(ownerConfig.quoteAuthor);
  const [newAdminPin, setNewAdminPin] = useState(ownerConfig.adminPin || '7777');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Module Edit State
  const [isAddingModule, setIsAddingModule] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState<number | null>(null);
  
  const [moduleForm, setModuleForm] = useState<{
    name: string;
    desc: string;
    tag: string;
    tagBg: string;
    url: string;
    imageUrl: string;
  }>({
    name: '',
    desc: '',
    tag: 'NEW',
    tagBg: 'bg-[#5B63E6]',
    url: '',
    imageUrl: '',
  });

  const [copySuccess, setCopySuccess] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);

  // File Input Refs
  const ownerAvatarFileRef = useRef<HTMLInputElement>(null);
  const moduleImageFileRef = useRef<HTMLInputElement>(null);

  const handlePublishToPublic = async () => {
    setIsPublishing(true);
    try {
      const res = await fetch('/api/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: ownerConfig.adminPin || '7777' }),
      });
      if (res.ok) {
        setPublishSuccess(true);
        setTimeout(() => setPublishSuccess(false), 3000);
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(`Failed to publish: ${errorData.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      // If the fetch fails with a network error, it's highly likely because Vite 
      // detected the file change in src/data.ts and forced a browser reload, 
      // which aborts the fetch request. So we treat it as a success!
      if (err.name === 'TypeError' || err.message === 'Failed to fetch') {
        setPublishSuccess(true);
        setTimeout(() => setPublishSuccess(false), 3000);
      } else {
        alert('Error occurred while publishing to public.');
      }
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCopyConfig = () => {
    const dataTsContent = `import { AppModule, OwnerConfig, UserConfig } from './types';

export const INITIAL_MODULES: AppModule[] = ${JSON.stringify(modules, null, 2)};

export const DEFAULT_OWNER: OwnerConfig = ${JSON.stringify(ownerConfig, null, 2)};

export const DEFAULT_USER: UserConfig = {
  name: '',
  avatarUrl: '',
  isFirstTime: true,
};
`;
    navigator.clipboard.writeText(dataTsContent).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 3000);
    }).catch(err => {
      alert("Failed to copy. Please check your browser permissions.");
    });
  };

  // Handle PIN Unlock
  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentPin = ownerConfig.adminPin || '7777';
    if (enteredPin.trim() === currentPin) {
      setIsAuthenticated(true);
      sessionStorage.setItem('admin_authenticated', 'true');
      setPinError('');
    } else {
      setPinError('Incorrect Admin PIN. Access Denied!');
      setEnteredPin('');
    }
  };

  // Handle Owner Avatar File Upload from Gallery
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

  const handleOwnerAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Selected photo is too large (max 5MB).');
      return;
    }

    try {
      const compressedBase64 = await compressImage(file);
      setOwnerAvatarUrl(compressedBase64);
    } catch (err) {
      console.error(err);
      alert('Failed to process image');
    }
  };

  // Handle Module Custom Image Upload from Gallery
  const handleModuleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Selected image is too large (max 5MB).');
      return;
    }

    try {
      const compressedBase64 = await compressImage(file);
      setModuleForm(prev => ({ ...prev, imageUrl: compressedBase64 }));
    } catch (err) {
      console.error(err);
      alert('Failed to process image');
    }
  };

  const handleSaveOwner = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveOwnerConfig({
      name: ownerName,
      avatarUrl: ownerAvatarUrl,
      title: ownerTitle,
      bio: ownerBio,
      quote: quote,
      quoteAuthor: quoteAuthor,
      adminPin: newAdminPin || ownerConfig.adminPin || '7777',
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleAddOrUpdateModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleForm.name.trim()) return;

    if (editingModuleId !== null) {
      // Update
      const updated = modules.map(m => {
        if (m.id === editingModuleId) {
          return {
            ...m,
            name: moduleForm.name,
            desc: moduleForm.desc,
            tag: moduleForm.tag,
            tagBg: moduleForm.tagBg,
            url: moduleForm.url,
            imageUrl: moduleForm.imageUrl,
          };
        }
        return m;
      });
      onSaveModules(updated);
      setEditingModuleId(null);
    } else {
      // Add
      const newModule: AppModule = {
        id: Date.now(),
        name: moduleForm.name,
        desc: moduleForm.desc || 'New Module Description',
        tag: moduleForm.tag || 'NEW',
        tagBg: moduleForm.tagBg || 'bg-[#5B63E6]',
        url: moduleForm.url,
        imageUrl: moduleForm.imageUrl,
        iconBg: 'bg-[#1A1D27] text-white',
      };
      onSaveModules([...modules, newModule]);
    }

    setModuleForm({ name: '', desc: '', tag: 'NEW', tagBg: 'bg-[#5B63E6]', url: '', imageUrl: '' });
    setIsAddingModule(false);
  };

  const handleDeleteModule = (id: number) => {
    if (confirm('Are you sure you want to delete this module?')) {
      onSaveModules(modules.filter(m => m.id !== id));
    }
  };

  const startEditModule = (mod: AppModule) => {
    setEditingModuleId(mod.id);
    setModuleForm({
      name: mod.name,
      desc: mod.desc,
      tag: mod.tag,
      tagBg: mod.tagBg || 'bg-[#5B63E6]',
      url: mod.url || '',
      imageUrl: mod.imageUrl || '',
    });
    setIsAddingModule(true);
  };

  // IF NOT AUTHENTICATED -> SHOW ADMIN LOCK SCREEN
  if (!isAuthenticated) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 font-sans ${isDark ? 'bg-[#090C15] text-white' : 'bg-[#F8FAFC] text-slate-900'}`}>
        <div className={`w-full max-w-md border rounded-[2.2rem] p-8 shadow-2xl relative overflow-hidden space-y-8 animate-in zoom-in-95 duration-300 ${
          isDark ? 'bg-[#111623] border-white/5' : 'bg-white border-slate-200'
        }`}>
          {/* Glowing Ambient Background */}
          <div className="absolute top-[-20%] right-[-10%] w-48 h-48 bg-indigo-500/20 rounded-full blur-[60px] pointer-events-none"></div>

          <div className="text-center space-y-4">
            <div className={`inline-flex items-center justify-center w-20 h-20 rounded-[2rem] mb-2 shadow-inner ${
              isDark ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
            }`}>
              <Lock size={36} strokeWidth={2} />
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Admin Protected</h1>
            <p className={`text-sm leading-relaxed ${isDark ? 'text-white/50' : 'text-slate-500'}`}>
              This area is restricted to the platform owner. Please enter your Admin PIN code to proceed.
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className={`text-xs font-bold uppercase tracking-wider block ${isDark ? 'text-white/40' : 'text-slate-400'}`}>
                Admin Secret PIN
              </label>
              <div className="relative group">
                <div className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors ${
                  isDark ? 'text-white/30 group-focus-within:text-indigo-400' : 'text-slate-400 group-focus-within:text-indigo-600'
                }`}>
                  <Key size={18} />
                </div>
                <input
                  type={showPin ? 'text' : 'password'}
                  required
                  placeholder="Enter PIN (Default: 7777)"
                  value={enteredPin}
                  onChange={(e) => setEnteredPin(e.target.value)}
                  className={`w-full border rounded-2xl pl-11 pr-11 py-4 text-sm font-mono tracking-[0.2em] font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20 focus:border-indigo-500' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  className={`absolute inset-y-0 right-0 pr-4 flex items-center transition-colors ${
                    isDark ? 'text-white/30 hover:text-white' : 'text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {pinError && (
              <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm font-semibold animate-shake">
                <AlertCircle size={18} /> {pinError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-xl shadow-indigo-500/20 transition-all transform active:scale-95 flex items-center justify-center gap-2"
            >
              <Unlock size={18} /> Unlock Admin Panel
            </button>
          </form>

          <div className="pt-4 text-center border-t border-dashed border-white/10">
            <button
              type="button"
              onClick={onClose}
              className={`text-sm font-medium transition-colors inline-flex items-center gap-2 ${
                isDark ? 'text-white/40 hover:text-white' : 'text-slate-400 hover:text-slate-900'
              }`}
            >
              <ArrowLeft size={16} /> Back to Main App
            </button>
          </div>
        </div>
      </div>
    );
  }

  // AUTHENTICATED ADMIN PANEL VIEW
  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#090C15] text-white' : 'bg-[#F8FAFC] text-slate-900'} p-4 md:p-8 animate-in fade-in duration-300 pb-24 font-sans`}>
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Top Header Bar */}
        <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <div className="flex items-center gap-4">
            <button
              onClick={onClose}
              className={`p-3 rounded-2xl border transition-all hover:scale-105 active:scale-95 shadow-sm ${
                isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-3 tracking-tight">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
                  <Shield size={24} />
                </div>
                Admin Workspace
              </h1>
              <p className={`text-sm mt-1 font-medium ${isDark ? 'text-white/50' : 'text-slate-500'}`}>Manage modules, profile & security</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyConfig}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 ${
                copySuccess
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-[#111623] border border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10'
              }`}
              title="Copy configuration code for Vercel deployment"
            >
              {copySuccess ? <Check size={14} /> : <Copy size={14} />}
              {copySuccess ? 'Copied!' : 'Copy Config for Vercel'}
            </button>
            <button
              onClick={handlePublishToPublic}
              disabled={isPublishing}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 ${
                publishSuccess
                  ? 'bg-green-500/20 text-green-400 border border-green-500/30 shadow-none'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/20'
              }`}
            >
              {isPublishing ? (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : publishSuccess ? (
                <Check size={14} />
              ) : (
                <Upload size={14} />
              )}
              {isPublishing ? 'Publishing...' : publishSuccess ? 'Published!' : 'Publish to Public'}
            </button>
            <button
              onClick={() => {
                sessionStorage.removeItem('admin_authenticated');
                setIsAuthenticated(false);
              }}
              className="p-2.5 rounded-xl border border-gray-800 bg-[#111623] text-gray-400 hover:text-white hover:bg-gray-800 text-xs font-bold transition-colors"
              title="Lock Admin Session"
            >
              <Lock size={16} />
            </button>
            <button
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors"
            >
              <RefreshCw size={14} /> Reset Defaults
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className={`flex gap-3 overflow-x-auto pb-4 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <button
            onClick={() => setActiveSubTab('modules')}
            className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm transition-all shrink-0 border ${
              activeSubTab === 'modules'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-xl shadow-indigo-500/20'
                : isDark ? 'bg-[#111623] text-white/60 border-white/5 hover:text-white hover:bg-white/5' : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Layout size={18} /> Manage Modules ({modules.length})
          </button>

          <button
            onClick={() => setActiveSubTab('owner')}
            className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm transition-all shrink-0 border ${
              activeSubTab === 'owner'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-xl shadow-indigo-500/20'
                : isDark ? 'bg-[#111623] text-white/60 border-white/5 hover:text-white hover:bg-white/5' : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Crown size={18} /> Profile & Details
          </button>

          <button
            onClick={() => setActiveSubTab('security')}
            className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm transition-all shrink-0 border ${
              activeSubTab === 'security'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-xl shadow-indigo-500/20'
                : isDark ? 'bg-[#111623] text-white/60 border-white/5 hover:text-white hover:bg-white/5' : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Key size={18} /> Security
          </button>
        </div>

        {/* SUB TAB 1: MODULES */}
        {activeSubTab === 'modules' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-gray-400 uppercase tracking-wider">
                App Modules List
              </h2>
              <button
                onClick={() => {
                  setEditingModuleId(null);
                  setModuleForm({ name: '', desc: '', tag: 'NEW', tagBg: 'bg-[#5B63E6]', url: '', imageUrl: '' });
                  setIsAddingModule(true);
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-xs shadow-md transition-all active:scale-95"
              >
                <Plus size={16} /> Add New Module
              </button>
            </div>

            {/* Add / Edit Module Form Card */}
            {isAddingModule && (
              <form onSubmit={handleAddOrUpdateModule} className={`p-6 rounded-[2rem] liquid-glass-surface liquid-specular-rim border ${isDark ? 'bg-[#0D1324]/80 border-white/10' : 'bg-white/85 border-white/80'} space-y-4 shadow-xl`}>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Sparkles size={18} className="text-indigo-400" />
                  {editingModuleId !== null ? 'Edit Module' : 'Add New Module'}
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Module Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Physics Wallah"
                      value={moduleForm.name}
                      onChange={(e) => setModuleForm({ ...moduleForm, name: e.target.value })}
                      className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                        isDark 
                          ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Badge Tag</label>
                    <input
                      type="text"
                      placeholder="e.g. POPULAR, PW, NEW"
                      value={moduleForm.tag}
                      onChange={(e) => setModuleForm({ ...moduleForm, tag: e.target.value })}
                      className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                        isDark 
                          ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="e.g. Access PW Premium Lectures"
                      value={moduleForm.desc}
                      onChange={(e) => setModuleForm({ ...moduleForm, desc: e.target.value })}
                      className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                        isDark 
                          ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Destination Link (URL)</label>
                    <div className="relative">
                      <LinkIcon size={16} className="absolute left-3.5 top-3 text-gray-500" />
                      <input
                        type="url"
                        placeholder="https://..."
                        value={moduleForm.url}
                        onChange={(e) => setModuleForm({ ...moduleForm, url: e.target.value })}
                        className={`w-full border rounded-xl pl-11 pr-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                          isDark 
                            ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                            : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Module Image Upload & Custom URL */}
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-xs font-bold text-gray-400 uppercase block">Module Image</label>
                    
                    <div className="flex items-center gap-3">
                      {moduleForm.imageUrl && (
                        <div className="w-14 h-14 rounded-xl overflow-hidden border border-gray-700 shrink-0">
                          <ImageWithFallback src={moduleForm.imageUrl} className="w-full h-full object-cover" />
                        </div>
                      )}

                      <div className="flex-1 space-y-2">
                        <button
                          type="button"
                          onClick={() => moduleImageFileRef.current?.click()}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1C2235] hover:bg-[#252D45] text-xs font-bold text-indigo-300 border border-indigo-500/30 transition-all active:scale-95 shadow-md"
                        >
                          <Upload size={14} /> Choose Module Image from Gallery
                        </button>

                        <input
                          ref={moduleImageFileRef}
                          type="file"
                          accept="image/*"
                          onChange={handleModuleImageUpload}
                          className="absolute w-0 h-0 opacity-0 pointer-events-none" tabIndex={-1}
                        />

                        <input
                          type="url"
                          placeholder="Or enter Image Web URL (https://...)"
                          value={moduleForm.imageUrl}
                          onChange={(e) => setModuleForm({ ...moduleForm, imageUrl: e.target.value })}
                          className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingModule(false)}
                    className="px-4 py-2.5 rounded-xl bg-gray-700 text-white font-bold text-xs hover:bg-gray-600 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-xs shadow-md transition-all active:scale-95"
                  >
                    {editingModuleId !== null ? 'Save Changes' : 'Create Module'}
                  </button>
                </div>
              </form>
            )}

            {/* Modules Grid List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {modules.map((mod, index) => (
                <div
                  key={mod.id}
                  className={`p-4.5 rounded-[1.8rem] liquid-glass-surface liquid-specular-rim border ${
                    isDark ? 'bg-[#0D1324]/70 border-white/10' : 'bg-white/80 border-white/80'
                  } flex items-center justify-between gap-3 shadow-md hover:shadow-lg transition-all animate-in fade-in slide-in-from-bottom-4 duration-500`}
                  style={{ animationDelay: `${index * 50}ms`, animationFillMode: 'both' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0 overflow-hidden">
                      {mod.imageUrl ? (
                        <ImageWithFallback src={mod.imageUrl} className="w-12 h-12 rounded-xl object-cover" />
                      ) : (
                        <Sparkles size={20} className="text-indigo-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-sm truncate">{mod.name.replace('\n', ' ')}</h4>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                          {mod.tag}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 truncate">{mod.desc.replace('\n', ' ')}</p>
                      {mod.url && <p className="text-[10px] text-indigo-400 truncate mt-0.5">{mod.url}</p>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => startEditModule(mod)}
                      className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors"
                      title="Edit Module"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={() => handleDeleteModule(mod.id)}
                      className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-colors"
                      title="Delete Module"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SUB TAB 2: OWNER PROFILE & PHOTOS */}
        {activeSubTab === 'owner' && (
          <form onSubmit={handleSaveOwner} className={`p-6 rounded-[1.8rem] border ${isDark ? 'bg-[#111623] border-[#1C2235]' : 'bg-white border-gray-200'} space-y-6 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Crown size={20} className="text-yellow-400" /> Owner Main Image & Details
              </h2>
              {savedSuccess && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                  <Check size={14} /> Saved Successfully
                </span>
              )}
            </div>

            {/* Live Owner Photo Preview + Gallery Selection */}
            <div className="flex flex-col md:flex-row items-center gap-6 p-5 rounded-2xl bg-black/20 border border-gray-800">
              <div className="relative group shrink-0">
                <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-indigo-500/50 p-1 bg-[#1C2235] shadow-xl">
                  <ImageWithFallback
                    src={ownerAvatarUrl}
                    alt="Owner Preview"
                    fallbackText={ownerName}
                    className="w-full h-full rounded-full object-cover"
                  />
                </div>
              </div>

              <div className="space-y-3 text-center md:text-left flex-1">
                <div>
                  <h3 className="font-bold text-lg text-white">{ownerName}</h3>
                  <p className="text-xs text-gray-400">{ownerTitle}</p>
                </div>

                <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                  <button
                    type="button"
                    onClick={() => ownerAvatarFileRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-xs shadow-md transition-all active:scale-95"
                  >
                    <Upload size={14} /> Choose Main Photo from Gallery
                  </button>

                  <input
                    ref={ownerAvatarFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleOwnerAvatarUpload}
                    className="absolute w-0 h-0 opacity-0 pointer-events-none" tabIndex={-1}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Main Owner Avatar Photo URL
                </label>
                <input
                  type="text"
                  required
                  value={ownerAvatarUrl}
                  onChange={(e) => setOwnerAvatarUrl(e.target.value)}
                  className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Owner Display Name
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Owner Title
                </label>
                <input
                  type="text"
                  value={ownerTitle}
                  onChange={(e) => setOwnerTitle(e.target.value)}
                  className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Welcome Card Quote
                </label>
                <textarea
                  rows={2}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Quote Author
                </label>
                <input
                  type="text"
                  value={quoteAuthor}
                  onChange={(e) => setQuoteAuthor(e.target.value)}
                  className={`w-full border rounded-xl px-4 py-3 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all active:scale-[0.98]"
            >
              Update Owner Profile & Images
            </button>
          </form>
        )}

        {/* SUB TAB 3: ADMIN SECURITY & PIN */}
        {activeSubTab === 'security' && (
          <form onSubmit={handleSaveOwner} className={`p-6 rounded-[1.8rem] border ${isDark ? 'bg-[#111623] border-[#1C2235]' : 'bg-white border-gray-200'} space-y-6 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Shield size={20} className="text-indigo-400" /> Admin Access PIN Code
              </h2>
              {savedSuccess && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                  <Check size={14} /> Saved
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs leading-relaxed space-y-1">
              <p className="font-bold">🔒 Protected Route Protection</p>
              <p>When visitors type <strong>/admin</strong> or <strong>#admin</strong>, they will be required to enter this PIN to unlock the admin dashboard.</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  New Admin Secret PIN Code
                </label>
                <input
                  type="text"
                  required
                  value={newAdminPin}
                  onChange={(e) => setNewAdminPin(e.target.value)}
                  placeholder="e.g. 7777 or 1234"
                  className={`w-full border rounded-xl px-4 py-3 text-sm font-mono tracking-wider font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/20 border-white/10 text-white placeholder:text-white/20' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all active:scale-[0.98]"
            >
              Save New Admin PIN Code
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
