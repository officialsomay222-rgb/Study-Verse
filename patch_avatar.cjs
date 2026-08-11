const fs = require('fs');

let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const oldCapsule = `        {/* Center Capsule */}
        <div className={\`flex-1 mx-3 flex items-center gap-3 pl-1.5 pr-4 py-1.5 rounded-[24px] backdrop-blur-xl transition-all \${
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
          )}`;

const newCapsule = `        {/* Center Capsule */}
        <div className={\`flex-1 mx-3 flex items-center gap-3 pl-[1px] pr-4 py-[1px] rounded-full backdrop-blur-xl transition-all \${
          isDark
            ? 'bg-[#1C2235]/80 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
            : 'bg-white/80 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
        }\`}>
          {module.imageUrl ? (
            <div className="w-[40px] h-[40px] rounded-full overflow-hidden shrink-0 shadow-sm">
              <ImageWithFallback src={module.imageUrl} alt={module.name} fallbackText={module.name.substring(0, 1)} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-[40px] h-[40px] rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Bot size={20} />
            </div>
          )}`;

code = code.replace(oldCapsule, newCapsule);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched avatar");
