const fs = require('fs');

let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Imports
code = code.replace(
  "import { ArrowUp,  User, Bot, X } from 'lucide-react';",
  "import { ArrowUp, User, Bot, X, ArrowLeft, MoreVertical, Paperclip } from 'lucide-react';"
);

// Background
code = code.replace(
  'className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-black/30 backdrop-blur-3xl" : "bg-black/20 backdrop-blur-3xl"}`}',
  'className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-[#090C15]/50 backdrop-blur-[40px]" : "bg-[#f4f6f9]/60 backdrop-blur-[40px]"}`}'
);

const oldHeader = `      <div 
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
        className={\`flex items-center justify-between px-6 pb-4 border-b \${isDark ? 'border-indigo-500/20 bg-[#090C15]/70' : 'border-indigo-500/20 bg-white/70'} backdrop-blur-3xl shadow-[0_4px_30px_rgba(99,102,241,0.1)] sticky top-0 z-10\`}>
        <div className="flex items-center gap-3">
          {module.imageUrl ? (
            <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-[0_0_15px_rgba(99,102,241,0.4)] shrink-0 ring-2 ring-indigo-500/30">
              <ImageWithFallback src={module.imageUrl} alt={module.name} fallbackText={module.name.substring(0, 1)} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-2xl bg-indigo-500 flex items-center justify-center text-white shadow-sm shrink-0">
              <Bot size={20} />
            </div>
          )}
          <div>
            <h2 className={\`font-extrabold text-lg leading-tight bg-clip-text text-transparent bg-gradient-to-r \${isDark ? 'from-white to-gray-400' : 'from-gray-900 to-gray-600'}\`}>{module.name}</h2>
            <p className={\`text-[11px] font-medium \${isDark ? 'text-indigo-400' : 'text-indigo-600'}\`}>AI Study Bot</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className={\`p-2 rounded-xl transition-all active:scale-95 \${isDark ? 'hover:bg-white/10 text-gray-300' : 'hover:bg-gray-100 text-gray-600'}\`}
        >
          <X size={22} strokeWidth={2.5} />
        </button>
      </div>`;

const newHeader = `      <div 
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
        className="flex items-center justify-between px-4 pb-2 sticky top-0 z-10"
      >
        {/* Left Circle (Back/Close) */}
        <button
          onClick={onClose}
          className={\`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xl transition-all active:scale-95 \${
            isDark 
              ? 'bg-[#1C2235]/80 text-gray-200 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]' 
              : 'bg-white/80 text-gray-700 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
          }\`}
        >
          <ArrowLeft size={22} strokeWidth={2.5} />
        </button>

        {/* Center Capsule */}
        <div className={\`flex items-center gap-2 pl-1 pr-5 py-1 rounded-full backdrop-blur-xl transition-all \${
          isDark
            ? 'bg-[#1C2235]/80 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
            : 'bg-white/80 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
        }\`}>
          {module.imageUrl ? (
            <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 shadow-sm border border-black/10">
              <ImageWithFallback src={module.imageUrl} alt={module.name} fallbackText={module.name.substring(0, 1)} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shrink-0 shadow-sm border border-black/10">
              <Bot size={16} />
            </div>
          )}
          <div className="flex flex-col justify-center">
            <h2 className={\`font-bold text-[14.5px] leading-tight \${isDark ? 'text-white' : 'text-gray-900'}\`}>{module.name}</h2>
            <p className={\`text-[11px] font-medium leading-tight \${isDark ? 'text-indigo-400' : 'text-indigo-600'}\`}>online</p>
          </div>
        </div>

        {/* Right Circle (Options) */}
        <button
          className={\`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xl transition-all active:scale-95 \${
            isDark 
              ? 'bg-[#1C2235]/80 text-gray-200 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]' 
              : 'bg-white/80 text-gray-700 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
          }\`}
        >
          <MoreVertical size={22} strokeWidth={2.5} />
        </button>
      </div>`;

code = code.replace(oldHeader, newHeader);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched header");
