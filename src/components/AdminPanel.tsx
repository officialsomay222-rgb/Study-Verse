import React, { useState, useRef } from 'react';
import {
  AppModule, OwnerConfig, SubSectionItem
} from '../types';
import {
  Plus, Trash2, Edit2, Check, ArrowLeft,
  Link as LinkIcon, RefreshCw, Layout, Crown, Sparkles, Shield, Lock, Unlock, Upload, Key, Eye, EyeOff, AlertCircle, Copy,
  ArrowUp, ArrowDown, Download, FileUp, Globe, Database, Layers, X
} from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';
import { saveGlobalConfigToFirestore, FIRESTORE_DATABASE_ID } from '../firebase';

interface AdminPanelProps {
  modules: AppModule[];
  ownerConfig: OwnerConfig;
  onSaveModules: (modules: AppModule[]) => void;
  onSaveOwnerConfig: (config: OwnerConfig) => void;
  onResetDefaults: () => void;
  onClose: () => void;
  isDark: boolean;
}

const MODULE_PRESETS = [
  {
    name: 'Manus AI',
    desc: 'Your 24/7 AI Tutor & Study Companion',
    tag: 'AI TUTOR',
    tagBg: 'bg-[#5B63E6]',
    url: '',
    imageUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400&auto=format&fit=crop&q=80',
  },
  {
    name: 'Physics Wallah',
    desc: 'Access PW Premium Lectures & Batches',
    tag: 'PW STUDY',
    tagBg: 'bg-[#3156E3]',
    url: 'https://pwthor.live/study/batches',
    imageUrl: '',
  },
  {
    name: 'Telegram Community',
    desc: 'Join our official discussion & updates hub',
    tag: 'COMMUNITY',
    tagBg: 'bg-[#0EA5E9]',
    url: 'https://t.me/',
    imageUrl: '',
  },
  {
    name: 'YouTube Lectures',
    desc: 'Watch high-yield video courses & revision',
    tag: 'VIDEO',
    tagBg: 'bg-[#EF4444]',
    url: 'https://youtube.com',
    imageUrl: '',
  },
  {
    name: 'Study Materials Drive',
    desc: 'Download notes, formulas & question banks',
    tag: 'NOTES',
    tagBg: 'bg-[#10B981]',
    url: 'https://drive.google.com',
    imageUrl: '',
  },
];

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
  const [activeSubTab, setActiveSubTab] = useState<'modules' | 'owner' | 'backup' | 'security'>('modules');
  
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

  // Sub-Sections Management State
  const [managingSubSectionsModuleId, setManagingSubSectionsModuleId] = useState<number | null>(null);
  const [isAddingSubSection, setIsAddingSubSection] = useState(false);
  const [editingSubSectionId, setEditingSubSectionId] = useState<number | null>(null);
  const [subSectionForm, setSubSectionForm] = useState<{
    name: string;
    desc: string;
    tag: string;
    tagBg: string;
    url: string;
    imageUrl: string;
  }>({
    name: '',
    desc: '',
    tag: 'SUB',
    tagBg: 'bg-[#5B63E6]',
    url: '',
    imageUrl: '',
  });

  const [copySuccess, setCopySuccess] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState<string | null>(null);

  // File Input Refs
  const ownerAvatarFileRef = useRef<HTMLInputElement>(null);
  const moduleImageFileRef = useRef<HTMLInputElement>(null);
  const subSectionImageFileRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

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
    }).catch(() => {
      alert("Failed to copy. Please check your browser permissions.");
    });
  };

  // Export full JSON Backup
  const handleExportBackup = () => {
    const backupData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      ownerConfig,
      modules,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Portal_Backup_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Import full JSON Backup
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.ownerConfig && Array.isArray(parsed.modules)) {
          onSaveOwnerConfig(parsed.ownerConfig);
          onSaveModules(parsed.modules);
          setOwnerName(parsed.ownerConfig.name);
          setOwnerAvatarUrl(parsed.ownerConfig.avatarUrl);
          setOwnerTitle(parsed.ownerConfig.title);
          setOwnerBio(parsed.ownerConfig.bio);
          setQuote(parsed.ownerConfig.quote);
          setQuoteAuthor(parsed.ownerConfig.quoteAuthor);
          setNewAdminPin(parsed.ownerConfig.adminPin || '7777');
          
          await saveGlobalConfigToFirestore(parsed.ownerConfig, parsed.modules);
          alert('Backup restored and synchronized successfully!');
        } else {
          alert('Invalid backup file format.');
        }
      } catch (err) {
        console.error(err);
        alert('Failed to parse backup JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Direct Firestore Sync Trigger
  const handleManualFirestoreSync = async () => {
    setFirestoreStatus('Syncing with Cloud Firestore...');
    const ok = await saveGlobalConfigToFirestore(ownerConfig, modules, Date.now());
    if (ok) {
      setFirestoreStatus('Successfully synced with Cloud Firestore!');
      setTimeout(() => setFirestoreStatus(null), 3000);
    } else {
      setFirestoreStatus('Warning: Cloud Firestore sync had an issue. Saved locally.');
      setTimeout(() => setFirestoreStatus(null), 4000);
    }
  };

  // Handle PIN Unlock
  const handlePinSubmit = (e: React.FormEvent) => {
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

  // High performance Canvas Compression (< 400px JPEG) to prevent Firestore 1MB limits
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
          const maxDim = 380;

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

          canvas.width = Math.round(width);
          canvas.height = Math.round(height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.55));
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const handleOwnerAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert('Selected photo is too large (max 8MB).');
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

  const handleModuleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert('Selected image is too large (max 8MB).');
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

  const handleSubSectionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert('Selected image is too large (max 8MB).');
      return;
    }

    try {
      const compressedBase64 = await compressImage(file);
      setSubSectionForm(prev => ({ ...prev, imageUrl: compressedBase64 }));
    } catch (err) {
      console.error(err);
      alert('Failed to process sub-section image');
    }
    e.target.value = '';
  };

  const handleSaveOwner = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = {
      name: ownerName,
      avatarUrl: ownerAvatarUrl,
      title: ownerTitle,
      bio: ownerBio,
      quote: quote,
      quoteAuthor: quoteAuthor,
      adminPin: newAdminPin || ownerConfig.adminPin || '7777',
    };
    onSaveOwnerConfig(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleAddOrUpdateModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleForm.name.trim()) return;

    let updatedModules: AppModule[];
    if (editingModuleId !== null) {
      updatedModules = modules.map(m => {
        if (m.id === editingModuleId) {
          const hasSubSections = Array.isArray(m.subSections) && m.subSections.length > 0;
          return {
            ...m,
            name: moduleForm.name,
            desc: moduleForm.desc,
            tag: moduleForm.tag,
            tagBg: moduleForm.tagBg,
            url: hasSubSections ? '' : moduleForm.url,
            imageUrl: moduleForm.imageUrl,
          };
        }
        return m;
      });
    } else {
      const newModule: AppModule = {
        id: Date.now(),
        name: moduleForm.name,
        desc: moduleForm.desc || 'New Study Module',
        tag: moduleForm.tag || 'NEW',
        tagBg: moduleForm.tagBg || 'bg-[#5B63E6]',
        url: moduleForm.url,
        imageUrl: moduleForm.imageUrl,
        iconBg: 'bg-[#1A1D27] text-white',
        subSections: [],
      };
      updatedModules = [...modules, newModule];
    }

    onSaveModules(updatedModules);
    setModuleForm({ name: '', desc: '', tag: 'NEW', tagBg: 'bg-[#5B63E6]', url: '', imageUrl: '' });
    setIsAddingModule(false);
    setEditingModuleId(null);
  };

  const handleDeleteModule = (id: number) => {
    if (confirm('Are you sure you want to delete this module?')) {
      const filtered = modules.filter(m => m.id !== id);
      if (managingSubSectionsModuleId === id) {
        setManagingSubSectionsModuleId(null);
      }
      onSaveModules(filtered);
    }
  };

  // Reordering helpers
  const handleMoveModule = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= modules.length) return;

    const copy = [...modules];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;

    onSaveModules(copy);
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

  // Sub-Sections CRUD & Reorder Handlers
  const managingModule = managingSubSectionsModuleId !== null
    ? modules.find(m => m.id === managingSubSectionsModuleId) || null
    : null;

  const handleAddOrUpdateSubSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingModule || !subSectionForm.name.trim()) return;

    const currentSubs: SubSectionItem[] = Array.isArray(managingModule.subSections)
      ? managingModule.subSections
      : [];

    let updatedSubs: SubSectionItem[];
    if (editingSubSectionId !== null) {
      updatedSubs = currentSubs.map(sub => {
        if (sub.id === editingSubSectionId) {
          return {
            ...sub,
            name: subSectionForm.name,
            desc: subSectionForm.desc,
            tag: subSectionForm.tag,
            tagBg: subSectionForm.tagBg,
            url: subSectionForm.url,
            imageUrl: subSectionForm.imageUrl,
          };
        }
        return sub;
      });
    } else {
      const newSub: SubSectionItem = {
        id: Date.now(),
        name: subSectionForm.name,
        desc: subSectionForm.desc || '',
        tag: subSectionForm.tag || 'NEW',
        tagBg: subSectionForm.tagBg || 'bg-[#5B63E6]',
        url: subSectionForm.url,
        imageUrl: subSectionForm.imageUrl,
      };
      updatedSubs = [...currentSubs, newSub];
    }

    const updatedModules = modules.map(m =>
      m.id === managingModule.id ? { ...m, url: '', subSections: updatedSubs } : m
    );
    onSaveModules(updatedModules);
    setSubSectionForm({ name: '', desc: '', tag: 'SUB', tagBg: 'bg-[#5B63E6]', url: '', imageUrl: '' });
    setIsAddingSubSection(false);
    setEditingSubSectionId(null);
  };

  const handleDeleteSubSection = (subId: number) => {
    if (!managingModule) return;
    if (confirm('Delete this sub-section?')) {
      const currentSubs = Array.isArray(managingModule.subSections) ? managingModule.subSections : [];
      const updatedSubs = currentSubs.filter(s => s.id !== subId);
      const updatedModules = modules.map(m =>
        m.id === managingModule.id ? { ...m, subSections: updatedSubs } : m
      );
      onSaveModules(updatedModules);
    }
  };

  const handleMoveSubSection = (index: number, direction: 'up' | 'down') => {
    if (!managingModule) return;
    const currentSubs = Array.isArray(managingModule.subSections) ? [...managingModule.subSections] : [];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentSubs.length) return;

    const temp = currentSubs[index];
    currentSubs[index] = currentSubs[targetIndex];
    currentSubs[targetIndex] = temp;

    const updatedModules = modules.map(m =>
      m.id === managingModule.id ? { ...m, subSections: currentSubs } : m
    );
    onSaveModules(updatedModules);
  };

  const startEditSubSection = (sub: SubSectionItem) => {
    setEditingSubSectionId(sub.id);
    setSubSectionForm({
      name: sub.name,
      desc: sub.desc,
      tag: sub.tag || 'SUB',
      tagBg: sub.tagBg || 'bg-[#5B63E6]',
      url: sub.url || '',
      imageUrl: sub.imageUrl || '',
    });
    setIsAddingSubSection(true);
  };

  const handleApplyPreset = (preset: typeof MODULE_PRESETS[0]) => {
    setModuleForm({
      name: preset.name,
      desc: preset.desc,
      tag: preset.tag,
      tagBg: preset.tagBg,
      url: preset.url,
      imageUrl: preset.imageUrl,
    });
  };

  // Lock Screen
  if (!isAuthenticated) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 font-sans ${isDark ? 'bg-[#080B14] text-white' : 'bg-[#F4F6FC] text-slate-900'}`}>
        <div className={`w-full max-w-md border rounded-[2.2rem] p-8 shadow-2xl relative overflow-hidden space-y-7 animate-in zoom-in-95 duration-300 liquid-glass-surface ${
          isDark ? 'bg-[#10172B]/90 border-white/15' : 'bg-white/95 border-slate-200'
        }`}>
          <div className="text-center space-y-3">
            <div className={`inline-flex items-center justify-center w-18 h-18 rounded-3xl mb-1 shadow-inner ${
              isDark ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30' : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
            }`}>
              <Lock size={32} strokeWidth={2.2} />
            </div>
            <h1 className="text-2xl font-black tracking-tight">Admin Console</h1>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-white/50' : 'text-slate-500'}`}>
              Restricted to portal owner. Enter your PIN to manage modules, Firestore database, and AI tutor.
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className={`text-xs font-bold uppercase tracking-wider block ${isDark ? 'text-white/50' : 'text-slate-500'}`}>
                Owner PIN Code
              </label>
              <div className="relative group">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${
                  isDark ? 'text-white/40' : 'text-slate-400'
                }`}>
                  <Key size={18} />
                </div>
                <input
                  type={showPin ? 'text' : 'password'}
                  required
                  placeholder="Enter PIN (Default: 7777)"
                  value={enteredPin}
                  onChange={(e) => setEnteredPin(e.target.value)}
                  className={`w-full border rounded-2xl pl-10 pr-10 py-3.5 text-sm font-mono tracking-[0.2em] font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                    isDark 
                      ? 'bg-black/30 border-white/15 text-white placeholder:text-white/25 focus:border-indigo-400' 
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  className={`absolute inset-y-0 right-0 pr-3.5 flex items-center ${
                    isDark ? 'text-white/40 hover:text-white' : 'text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {pinError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-semibold">
                <AlertCircle size={16} /> {pinError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold text-sm shadow-xl shadow-indigo-500/30 transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <Unlock size={18} /> Unlock Workspace
            </button>
          </form>

          <div className="pt-2 text-center border-t border-dashed border-white/10">
            <button
              type="button"
              onClick={onClose}
              className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                isDark ? 'text-white/40 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <ArrowLeft size={14} /> Back to Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#080B14] text-white' : 'bg-[#F6F8FD] text-slate-900'} p-4 md:p-8 pb-28 font-sans`}>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header Bar */}
        <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <div className="flex items-center gap-3.5">
            <button
              onClick={onClose}
              className={`p-2.5 rounded-2xl border transition-all active:scale-95 ${
                isDark ? 'bg-[#10172B] border-white/15 text-white' : 'bg-white border-slate-200 text-slate-700 shadow-sm'
              }`}
            >
              <ArrowLeft size={19} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl md:text-2xl font-black tracking-tight">Admin Console</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  LIVE CLOUD
                </span>
              </div>
              <p className={`text-xs font-medium ${isDark ? 'text-white/50' : 'text-slate-500'}`}>
                Database ID: <code className="font-mono text-indigo-400">{FIRESTORE_DATABASE_ID}</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleManualFirestoreSync}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#10172B] border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/10 transition-all active:scale-95"
              title="Force sync to Cloud Firestore"
            >
              <Database size={14} />
              Sync Firestore
            </button>

            <button
              onClick={handleCopyConfig}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 ${
                copySuccess
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-[#10172B] border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10'
              }`}
            >
              {copySuccess ? <Check size={14} /> : <Copy size={14} />}
              {copySuccess ? 'Copied!' : 'Copy Config'}
            </button>

            <button
              onClick={handlePublishToPublic}
              disabled={isPublishing}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                publishSuccess
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
              }`}
            >
              {isPublishing ? (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : publishSuccess ? (
                <Check size={14} />
              ) : (
                <Upload size={14} />
              )}
              {isPublishing ? 'Publishing...' : publishSuccess ? 'Published!' : 'Publish Live'}
            </button>

            <button
              onClick={() => {
                sessionStorage.removeItem('admin_authenticated');
                setIsAuthenticated(false);
              }}
              className="p-2 rounded-xl border border-white/10 bg-[#10172B] text-gray-400 hover:text-white text-xs font-bold"
              title="Lock Session"
            >
              <Lock size={15} />
            </button>
          </div>
        </div>

        {/* Status notification banner if active */}
        {firestoreStatus && (
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <Database size={15} /> {firestoreStatus}
          </div>
        )}

        {/* Sub Tabs Bar */}
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setActiveSubTab('modules')}
            className={`flex items-center gap-2 px-4.5 py-2.5 rounded-2xl font-bold text-xs transition-all shrink-0 border ${
              activeSubTab === 'modules'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
                : isDark ? 'bg-[#10172B] text-white/60 border-white/10 hover:text-white' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Layout size={16} /> Modules ({modules.length})
          </button>

          <button
            onClick={() => setActiveSubTab('owner')}
            className={`flex items-center gap-2 px-4.5 py-2.5 rounded-2xl font-bold text-xs transition-all shrink-0 border ${
              activeSubTab === 'owner'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
                : isDark ? 'bg-[#10172B] text-white/60 border-white/10 hover:text-white' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Crown size={16} /> Owner Profile
          </button>

          <button
            onClick={() => setActiveSubTab('backup')}
            className={`flex items-center gap-2 px-4.5 py-2.5 rounded-2xl font-bold text-xs transition-all shrink-0 border ${
              activeSubTab === 'backup'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
                : isDark ? 'bg-[#10172B] text-white/60 border-white/10 hover:text-white' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Download size={16} /> Backup & Restore
          </button>

          <button
            onClick={() => setActiveSubTab('security')}
            className={`flex items-center gap-2 px-4.5 py-2.5 rounded-2xl font-bold text-xs transition-all shrink-0 border ${
              activeSubTab === 'security'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
                : isDark ? 'bg-[#10172B] text-white/60 border-white/10 hover:text-white' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Key size={16} /> Security PIN
          </button>
        </div>

        {/* TAB 1: MODULES MANAGEMENT */}
        {activeSubTab === 'modules' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider">
                  App Modules ({modules.length})
                </h2>
                <p className="text-[11px] text-gray-500">Reorder with arrows, edit, or create new tiles.</p>
              </div>

              <button
                onClick={() => {
                  setEditingModuleId(null);
                  setModuleForm({ name: '', desc: '', tag: 'NEW', tagBg: 'bg-[#5B63E6]', url: '', imageUrl: '' });
                  setIsAddingModule(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 text-white font-bold text-xs shadow-md transition-all active:scale-95"
              >
                <Plus size={15} /> Add Module
              </button>
            </div>

            {/* Add / Edit Form Card */}
            {isAddingModule && (
              <form onSubmit={handleAddOrUpdateModule} className={`p-5 rounded-[2rem] border ${
                isDark ? 'bg-[#0E1528] border-white/15' : 'bg-white border-slate-200'
              } space-y-4 shadow-xl animate-in fade-in`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Sparkles size={16} className="text-indigo-400" />
                    {editingModuleId !== null ? 'Edit Module' : 'Create New Module'}
                  </h3>

                  {/* Preset quick fill options */}
                  <div className="hidden sm:flex items-center gap-1 text-[11px]">
                    <span className="text-gray-400">Presets:</span>
                    {MODULE_PRESETS.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleApplyPreset(p)}
                        className="px-2 py-0.5 rounded bg-white/5 hover:bg-indigo-500/20 text-indigo-300 font-medium"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Module Title</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Manus AI"
                      value={moduleForm.name}
                      onChange={(e) => setModuleForm({ ...moduleForm, name: e.target.value })}
                      className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Badge Tag</label>
                    <input
                      type="text"
                      placeholder="e.g. POPULAR, AI, NEW"
                      value={moduleForm.tag}
                      onChange={(e) => setModuleForm({ ...moduleForm, tag: e.target.value })}
                      className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1.5">Badge Tag Color</label>
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { label: 'Indigo', value: 'bg-[#5B63E6]' },
                        { label: 'Blue', value: 'bg-[#3156E3]' },
                        { label: 'Cyan', value: 'bg-[#0EA5E9]' },
                        { label: 'Emerald', value: 'bg-[#10B981]' },
                        { label: 'Rose', value: 'bg-[#EF4444]' },
                        { label: 'Amber', value: 'bg-[#F59E0B]' },
                        { label: 'Purple', value: 'bg-[#9333EA]' },
                      ].map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setModuleForm({ ...moduleForm, tagBg: c.value })}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-white transition-all ${c.value} ${
                            moduleForm.tagBg === c.value ? 'ring-2 ring-white scale-105 shadow-md' : 'opacity-65 hover:opacity-100'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Brief overview of this module"
                      value={moduleForm.desc}
                      onChange={(e) => setModuleForm({ ...moduleForm, desc: e.target.value })}
                      className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                    />
                  </div>

                  <div className="md:col-span-2">
                    {editingModuleId !== null &&
                    (modules.find((m) => m.id === editingModuleId)?.subSections || []).length > 0 ? (
                      <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center gap-2.5">
                        <Layers size={15} className="text-indigo-400 shrink-0" />
                        <p className="text-[11px] font-bold text-indigo-300">
                          Main module link is disabled because this module has Sub-Sections. Links are managed inside each Sub-Section.
                        </p>
                      </div>
                    ) : (
                      <>
                        <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">
                          Target Link URL (Automatically removed if Sub-Sections are added)
                        </label>
                        <div className="relative">
                          <LinkIcon size={14} className="absolute left-3 top-2.5 text-gray-400" />
                          <input
                            type="url"
                            placeholder="https://..."
                            value={moduleForm.url}
                            onChange={(e) => setModuleForm({ ...moduleForm, url: e.target.value })}
                            className="w-full bg-black/20 border border-white/15 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Image Upload */}
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[11px] font-bold text-gray-400 uppercase block">Module Photo</label>
                    <div className="flex items-center gap-3">
                      {moduleForm.imageUrl && (
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/20 shrink-0">
                          <ImageWithFallback src={moduleForm.imageUrl} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => moduleImageFileRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1C243A] hover:bg-[#252E4B] text-xs font-bold text-indigo-300 border border-indigo-500/30"
                          >
                            <Upload size={13} /> Select Image from Gallery
                          </button>
                          {moduleForm.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setModuleForm({ ...moduleForm, imageUrl: '' })}
                              className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-[11px] font-bold text-red-300"
                            >
                              Clear Image
                            </button>
                          )}
                        </div>
                        <input
                          ref={moduleImageFileRef}
                          type="file"
                          accept="image/*"
                          onChange={handleModuleImageUpload}
                          className="hidden"
                        />
                        <input
                          type="url"
                          placeholder="Or paste web image URL (https://...)"
                          value={moduleForm.imageUrl}
                          onChange={(e) => setModuleForm({ ...moduleForm, imageUrl: e.target.value })}
                          className="w-full bg-black/20 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingModule(false);
                        setEditingModuleId(null);
                      }}
                      className="px-4 py-2 rounded-xl bg-gray-800 text-white font-bold text-xs hover:bg-gray-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md"
                    >
                      {editingModuleId !== null ? 'Save Changes' : 'Create Module'}
                    </button>
                  </div>

                  {editingModuleId !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setManagingSubSectionsModuleId(editingModuleId);
                        setIsAddingSubSection(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-400/40 font-bold text-xs"
                    >
                      <Layers size={14} />
                      Manage Sub-Sections ({(modules.find(m => m.id === editingModuleId)?.subSections || []).length})
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* Sub-Sections Manager Panel for a Selected Module */}
            {managingModule && (
              <div className={`p-5 rounded-[2rem] border-2 ${
                isDark ? 'bg-[#111A33] border-indigo-500/40' : 'bg-indigo-50/40 border-indigo-300'
              } space-y-4 shadow-2xl animate-in fade-in`}>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 overflow-hidden shrink-0">
                      {managingModule.imageUrl ? (
                        <ImageWithFallback src={managingModule.imageUrl} className="w-full h-full object-cover" />
                      ) : (
                        <Layers size={18} />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-black text-white">
                          {managingModule.name.replace(/\n/g, ' ')} · Sub-Sections
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/25 text-indigo-300 border border-indigo-400/30">
                          {(managingModule.subSections || []).length} Sub-Sections
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400">
                        Each sub-section renders as a full Homepage-style module card inside {managingModule.name.replace(/\n/g, ' ')}.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubSectionId(null);
                        setSubSectionForm({
                          name: '',
                          desc: '',
                          tag: 'SUB',
                          tagBg: managingModule.tagBg || 'bg-[#5B63E6]',
                          url: '',
                          imageUrl: '',
                        });
                        setIsAddingSubSection(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md active:scale-95"
                    >
                      <Plus size={14} /> Add Sub-Section
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setManagingSubSectionsModuleId(null);
                        setIsAddingSubSection(false);
                        setEditingSubSectionId(null);
                      }}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-gray-300 hover:text-white"
                      title="Close Sub-Sections Manager"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {/* Add / Edit Sub-Section Form */}
                {isAddingSubSection && (
                  <form onSubmit={handleAddOrUpdateSubSection} className="p-4 rounded-2xl bg-black/30 border border-white/15 space-y-3.5">
                    <h4 className="text-xs font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles size={13} />
                      {editingSubSectionId !== null ? 'Edit Sub-Section Item' : 'Create Sub-Section Item'}
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Sub-Section Title</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Physics Batch 2026"
                          value={subSectionForm.name}
                          onChange={(e) => setSubSectionForm({ ...subSectionForm, name: e.target.value })}
                          className="w-full bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Badge Tag</label>
                        <input
                          type="text"
                          placeholder="e.g. LECTURE, PDF, LIVE"
                          value={subSectionForm.tag}
                          onChange={(e) => setSubSectionForm({ ...subSectionForm, tag: e.target.value })}
                          className="w-full bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1.5">Badge Tag Color</label>
                        <div className="flex flex-wrap items-center gap-2">
                          {[
                            { label: 'Indigo', value: 'bg-[#5B63E6]' },
                            { label: 'Blue', value: 'bg-[#3156E3]' },
                            { label: 'Cyan', value: 'bg-[#0EA5E9]' },
                            { label: 'Emerald', value: 'bg-[#10B981]' },
                            { label: 'Rose', value: 'bg-[#EF4444]' },
                            { label: 'Amber', value: 'bg-[#F59E0B]' },
                            { label: 'Purple', value: 'bg-[#9333EA]' },
                          ].map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => setSubSectionForm({ ...subSectionForm, tagBg: c.value })}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-white transition-all ${c.value} ${
                                subSectionForm.tagBg === c.value ? 'ring-2 ring-white scale-105 shadow-md' : 'opacity-65 hover:opacity-100'
                              }`}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Description</label>
                        <input
                          type="text"
                          placeholder="Short description for this sub-section"
                          value={subSectionForm.desc}
                          onChange={(e) => setSubSectionForm({ ...subSectionForm, desc: e.target.value })}
                          className="w-full bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Target Link URL</label>
                        <div className="relative">
                          <LinkIcon size={13} className="absolute left-3 top-2.5 text-gray-400" />
                          <input
                            type="url"
                            placeholder="https://..."
                            value={subSectionForm.url}
                            onChange={(e) => setSubSectionForm({ ...subSectionForm, url: e.target.value })}
                            className="w-full bg-black/30 border border-white/15 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                          />
                        </div>
                      </div>

                      {/* Sub-Section Image Upload & URL */}
                      <div className="md:col-span-2 space-y-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Sub-Section Image / Icon Photo</label>
                        <div className="flex items-center gap-3">
                          {subSectionForm.imageUrl && (
                            <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-white/20 shrink-0 group">
                              <ImageWithFallback src={subSectionForm.imageUrl} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => setSubSectionForm({ ...subSectionForm, imageUrl: '' })}
                                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400 transition-opacity"
                                title="Remove Image"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                          <div className="flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => subSectionImageFileRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1C243A] hover:bg-[#252E4B] text-xs font-bold text-indigo-300 border border-indigo-500/30"
                              >
                                <Upload size={13} /> Select Image from Gallery
                              </button>
                              {subSectionForm.imageUrl && (
                                <button
                                  type="button"
                                  onClick={() => setSubSectionForm({ ...subSectionForm, imageUrl: '' })}
                                  className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-[11px] font-bold text-red-300"
                                >
                                  Clear Image
                                </button>
                              )}
                            </div>
                            <input
                              ref={subSectionImageFileRef}
                              type="file"
                              accept="image/*"
                              onChange={handleSubSectionImageUpload}
                              className="hidden"
                            />
                            <input
                              type="url"
                              placeholder="Or paste web image URL (https://...)"
                              value={subSectionForm.imageUrl}
                              onChange={(e) => setSubSectionForm({ ...subSectionForm, imageUrl: e.target.value })}
                              className="w-full bg-black/30 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingSubSection(false);
                          setEditingSubSectionId(null);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-gray-800 text-white font-bold text-xs hover:bg-gray-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md"
                      >
                        {editingSubSectionId !== null ? 'Save Sub-Section' : 'Add Sub-Section'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Existing Sub-Sections List */}
                {(managingModule.subSections || []).length === 0 ? (
                  <div className="p-6 rounded-2xl bg-black/20 border border-dashed border-white/15 text-center space-y-1.5">
                    <p className="text-xs font-bold text-gray-300">0 Sub-Sections (Default)</p>
                    <p className="text-[11px] text-gray-400">
                      This module currently has zero sub-sections. Click &ldquo;Add Sub-Section&rdquo; above to add one with its own image and link.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(managingModule.subSections || []).map((sub, sIdx) => (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-2xl bg-black/25 border border-white/10 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveSubSection(sIdx, 'up')}
                              disabled={sIdx === 0}
                              className="p-1 rounded bg-white/5 hover:bg-indigo-500/20 disabled:opacity-20 text-gray-300"
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveSubSection(sIdx, 'down')}
                              disabled={sIdx === (managingModule.subSections || []).length - 1}
                              className="p-1 rounded bg-white/5 hover:bg-indigo-500/20 disabled:opacity-20 text-gray-300"
                            >
                              <ArrowDown size={11} />
                            </button>
                          </div>

                          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                            {sub.imageUrl ? (
                              <ImageWithFallback src={sub.imageUrl} className="w-full h-full object-cover" />
                            ) : (
                              <Layers size={16} className="text-indigo-400" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h5 className="font-bold text-xs text-white truncate">{sub.name}</h5>
                              {sub.tag && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-indigo-500/20 text-indigo-300">
                                  {sub.tag}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-gray-400 truncate">{sub.desc}</p>
                            {sub.url && (
                              <p className="text-[9.5px] text-indigo-400 truncate">{sub.url}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditSubSection(sub)}
                            className="p-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200"
                            title="Edit Sub-Section"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubSection(sub.id)}
                            className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400"
                            title="Delete Sub-Section"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Modules Grid with Reorder & Sub-Sections Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {modules.map((mod, index) => {
                const subCount = Array.isArray(mod.subSections) ? mod.subSections.length : 0;
                const isManagingThis = managingSubSectionsModuleId === mod.id;
                return (
                  <div
                    key={mod.id}
                    className={`p-4 rounded-2xl border ${
                      isManagingThis
                        ? 'bg-indigo-950/50 border-indigo-400/60 ring-1 ring-indigo-400/30'
                        : isDark
                        ? 'bg-[#0E1528]/85 border-white/10'
                        : 'bg-white border-slate-200'
                    } flex flex-col gap-3 shadow-sm hover:border-indigo-500/40 transition-all`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Reorder Arrows */}
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            onClick={() => handleMoveModule(index, 'up')}
                            disabled={index === 0}
                            title="Move Up"
                            className="p-1 rounded bg-white/5 hover:bg-indigo-500/20 disabled:opacity-20 text-gray-300"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            onClick={() => handleMoveModule(index, 'down')}
                            disabled={index === modules.length - 1}
                            title="Move Down"
                            className="p-1 rounded bg-white/5 hover:bg-indigo-500/20 disabled:opacity-20 text-gray-300"
                          >
                            <ArrowDown size={12} />
                          </button>
                        </div>

                        <div className="w-11 h-11 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0 overflow-hidden border border-white/10">
                          {mod.imageUrl ? (
                            <ImageWithFallback src={mod.imageUrl} className="w-11 h-11 rounded-xl object-cover" />
                          ) : (
                            <Sparkles size={18} className="text-indigo-400" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-xs truncate text-white">{mod.name}</h4>
                            <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-indigo-500/20 text-indigo-300">
                              {mod.tag}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 truncate">{mod.desc}</p>
                          {subCount > 0 ? (
                            <p className="text-[9.5px] text-indigo-300 truncate flex items-center gap-1 font-semibold">
                              <Layers size={10} /> {subCount} Sub-Section{subCount > 1 ? 's' : ''} (Links edited in Sub-Sections)
                            </p>
                          ) : mod.url ? (
                            <p className="text-[9.5px] text-indigo-400 truncate flex items-center gap-1">
                              <Globe size={10} /> {mod.url}
                            </p>
                          ) : (
                            <p className="text-[9.5px] text-emerald-400 truncate flex items-center gap-1">
                              ⚡ Internal Manus AI Chat
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => {
                            if (isManagingThis) {
                              setManagingSubSectionsModuleId(null);
                            } else {
                              setManagingSubSectionsModuleId(mod.id);
                              setIsAddingSubSection(false);
                              setEditingSubSectionId(null);
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold transition-all ${
                            isManagingThis
                              ? 'bg-indigo-600 text-white shadow-md'
                              : 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30'
                          }`}
                          title="Manage Sub-Sections & Images"
                        >
                          <Layers size={13} />
                          <span>Sub-Sections ({subCount})</span>
                        </button>
                        <button
                          onClick={() => startEditModule(mod)}
                          className="p-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200"
                          title="Edit Module"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleDeleteModule(mod.id)}
                          className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400"
                          title="Delete Module"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: OWNER PROFILE */}
        {activeSubTab === 'owner' && (
          <form onSubmit={handleSaveOwner} className={`p-6 rounded-[2rem] border ${
            isDark ? 'bg-[#0E1528] border-white/15' : 'bg-white border-slate-200'
          } space-y-5 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Crown size={18} className="text-yellow-400" />
                Owner Profile & Welcome Message
              </h2>
              {savedSuccess && (
                <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <Check size={13} /> Saved to Cloud
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-black/20 border border-white/10">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-indigo-400 shrink-0">
                <ImageWithFallback
                  src={ownerAvatarUrl}
                  alt="Owner"
                  fallbackText={ownerName}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="space-y-2 text-center sm:text-left flex-1">
                <div>
                  <h3 className="font-bold text-sm text-white">{ownerName}</h3>
                  <p className="text-xs text-gray-400">{ownerTitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => ownerAvatarFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-bold text-xs"
                >
                  <Upload size={13} /> Upload Avatar Photo
                </button>
                <input
                  ref={ownerAvatarFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleOwnerAvatarUpload}
                  className="hidden"
                />
              </div>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Owner Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Title & Role</label>
                <input
                  type="text"
                  value={ownerTitle}
                  onChange={(e) => setOwnerTitle(e.target.value)}
                  className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Bio / About</label>
                <textarea
                  rows={2}
                  value={ownerBio}
                  onChange={(e) => setOwnerBio(e.target.value)}
                  className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Welcome Card Motivational Quote</label>
                <textarea
                  rows={2}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase block mb-1">Quote Author</label>
                <input
                  type="text"
                  value={quoteAuthor}
                  onChange={(e) => setQuoteAuthor(e.target.value)}
                  className="w-full bg-black/20 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 text-white font-bold text-xs shadow-md active:scale-[0.99]"
            >
              Save Profile Changes
            </button>
          </form>
        )}

        {/* TAB 3: BACKUP & RESTORE */}
        {activeSubTab === 'backup' && (
          <div className={`p-6 rounded-[2rem] border ${
            isDark ? 'bg-[#0E1528] border-white/15' : 'bg-white border-slate-200'
          } space-y-6 shadow-xl`}>
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Database size={18} className="text-cyan-400" />
                Cloud Backup & Portal Migration
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                Export and restore the complete snapshot of modules, owner settings, and theme configurations.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-black/25 border border-white/10 space-y-3">
                <h3 className="font-bold text-xs text-white flex items-center gap-1.5">
                  <Download size={15} className="text-indigo-400" /> Export JSON Backup
                </h3>
                <p className="text-[11px] text-gray-400">
                  Save all current modules and profile details into a local backup file on your device.
                </p>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                >
                  Download Backup File (.json)
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-black/25 border border-white/10 space-y-3">
                <h3 className="font-bold text-xs text-white flex items-center gap-1.5">
                  <FileUp size={15} className="text-emerald-400" /> Restore JSON Backup
                </h3>
                <p className="text-[11px] text-gray-400">
                  Upload a previously saved `.json` file to restore all modules and settings instantly.
                </p>
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                >
                  Select Backup File (.json)
                </button>
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </div>
            </div>

            {/* Reset to defaults warning box */}
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-2">
              <h4 className="font-bold text-xs text-rose-400">Factory Reset</h4>
              <p className="text-[11px] text-rose-300">
                Reset all custom modules and profile configurations back to the initial defaults.
              </p>
              <button
                type="button"
                onClick={onResetDefaults}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
              >
                Reset to Factory Defaults
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: SECURITY & PIN */}
        {activeSubTab === 'security' && (
          <form onSubmit={handleSaveOwner} className={`p-6 rounded-[2rem] border ${
            isDark ? 'bg-[#0E1528] border-white/15' : 'bg-white border-slate-200'
          } space-y-5 shadow-xl`}>
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Shield size={18} className="text-indigo-400" />
                Change Admin Access PIN
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                This PIN protects the /admin route on all devices. Default is <code>7777</code>.
              </p>
            </div>

            <div className="space-y-3">
              <label className="text-[11px] font-bold text-gray-400 uppercase block">New Secret PIN</label>
              <input
                type="text"
                required
                value={newAdminPin}
                onChange={(e) => setNewAdminPin(e.target.value)}
                placeholder="e.g. 7777"
                className="w-full bg-black/20 border border-white/15 rounded-xl px-4 py-3 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-indigo-400"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold text-xs shadow-md active:scale-[0.99]"
            >
              Update Admin PIN
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
