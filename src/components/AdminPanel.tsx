import React, { useState } from 'react';
import {
  AppModule, OwnerConfig
} from '../types';
import {
  Plus, Trash2, Edit2, Check, ArrowLeft, Image as ImageIcon,
  Link as LinkIcon, RefreshCw, Layout, Crown, Sparkles, Shield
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
  const [activeSubTab, setActiveSubTab] = useState<'modules' | 'owner'>('modules');
  
  // Owner Edit State
  const [ownerName, setOwnerName] = useState(ownerConfig.name);
  const [ownerAvatarUrl, setOwnerAvatarUrl] = useState(ownerConfig.avatarUrl);
  const [ownerTitle, setOwnerTitle] = useState(ownerConfig.title);
  const [ownerBio, setOwnerBio] = useState(ownerConfig.bio);
  const [quote, setQuote] = useState(ownerConfig.quote);
  const [quoteAuthor, setQuoteAuthor] = useState(ownerConfig.quoteAuthor);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // New Module State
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

  const handleSaveOwner = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveOwnerConfig({
      name: ownerName,
      avatarUrl: ownerAvatarUrl,
      title: ownerTitle,
      bio: ownerBio,
      quote: quote,
      quoteAuthor: quoteAuthor,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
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

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#090C15] text-white' : 'bg-gray-100 text-gray-900'} p-4 md:p-8 animate-in fade-in duration-300 pb-24`}>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className={`p-2.5 rounded-xl border transition-colors ${
                isDark ? 'bg-[#111623] border-[#1C2235] hover:bg-[#1C2235]' : 'bg-white border-gray-200 hover:bg-gray-50'
              }`}
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2">
                <Shield size={22} className="text-indigo-400" /> Admin Dashboard
              </h1>
              <p className="text-xs text-gray-400">Route: /admin — Manage images, modules, and platform info</p>
            </div>
          </div>

          <button
            onClick={onResetDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors"
          >
            <RefreshCw size={14} /> Reset Defaults
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-3 border-b border-gray-800 pb-3">
          <button
            onClick={() => setActiveSubTab('modules')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all ${
              activeSubTab === 'modules'
                ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                : 'bg-black/20 text-gray-400 hover:text-white'
            }`}
          >
            <Layout size={16} /> Manage Modules ({modules.length})
          </button>
          <button
            onClick={() => setActiveSubTab('owner')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all ${
              activeSubTab === 'owner'
                ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                : 'bg-black/20 text-gray-400 hover:text-white'
            }`}
          >
            <Crown size={16} /> Owner & Main Images
          </button>
        </div>

        {/* SUB TAB: MODULES */}
        {activeSubTab === 'modules' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-400 uppercase tracking-wider">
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

            {/* Add / Edit Module Form Modal/Card */}
            {isAddingModule && (
              <form onSubmit={handleAddOrUpdateModule} className={`p-6 rounded-[1.5rem] border ${isDark ? 'bg-[#111623] border-[#1C2235]' : 'bg-white border-gray-200'} space-y-4 shadow-xl`}>
                <h3 className="text-lg font-bold">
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
                      className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Badge Tag</label>
                    <input
                      type="text"
                      placeholder="e.g. POPULAR, PW, NEW"
                      value={moduleForm.tag}
                      onChange={(e) => setModuleForm({ ...moduleForm, tag: e.target.value })}
                      className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="e.g. Access PW Premium Lectures"
                      value={moduleForm.desc}
                      onChange={(e) => setModuleForm({ ...moduleForm, desc: e.target.value })}
                      className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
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
                        className="w-full bg-[#1C2235] border border-gray-700 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Custom Image URL (Optional)</label>
                    <div className="relative">
                      <ImageIcon size={16} className="absolute left-3.5 top-3 text-gray-500" />
                      <input
                        type="url"
                        placeholder="https://..."
                        value={moduleForm.imageUrl}
                        onChange={(e) => setModuleForm({ ...moduleForm, imageUrl: e.target.value })}
                        className="w-full bg-[#1C2235] border border-gray-700 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingModule(false)}
                    className="px-4 py-2.5 rounded-xl bg-gray-700 text-white font-bold text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-xs shadow-md"
                  >
                    {editingModuleId !== null ? 'Save Changes' : 'Create Module'}
                  </button>
                </div>
              </form>
            )}

            {/* Modules Grid List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {modules.map((mod) => (
                <div
                  key={mod.id}
                  className={`p-4 rounded-[1.5rem] border ${
                    isDark ? 'bg-[#111623] border-[#1C2235]' : 'bg-white border-gray-200'
                  } flex items-center justify-between gap-3`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0">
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
                      className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={() => handleDeleteModule(mod.id)}
                      className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SUB TAB: OWNER & MAIN IMAGES */}
        {activeSubTab === 'owner' && (
          <form onSubmit={handleSaveOwner} className={`p-6 rounded-[1.5rem] border ${isDark ? 'bg-[#111623] border-[#1C2235]' : 'bg-white border-gray-200'} space-y-6 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Crown size={20} className="text-yellow-400" /> Customize Owner Profile & Images
              </h2>
              {savedSuccess && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full">
                  <Check size={14} /> Saved Successfully
                </span>
              )}
            </div>

            {/* Live Preview */}
            <div className="flex items-center gap-4 p-4 rounded-xl bg-black/20 border border-gray-800">
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-indigo-400 shrink-0">
                <ImageWithFallback
                  src={ownerAvatarUrl}
                  alt="Owner Preview"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">{ownerName}</h3>
                <p className="text-xs text-gray-400">{ownerTitle}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Main Owner Avatar Image URL
                </label>
                <input
                  type="url"
                  required
                  value={ownerAvatarUrl}
                  onChange={(e) => setOwnerAvatarUrl(e.target.value)}
                  className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                  Owner Name
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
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
                  className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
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
                  className="w-full bg-[#1C2235] border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all"
            >
              Update Owner Settings
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
