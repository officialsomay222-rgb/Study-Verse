const fs = require('fs');

let chatCode = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Text Spread (remove max-w-3xl, make it w-full max-w-5xl, adjust bubble max-width)
chatCode = chatCode.replace(
  /className=\{`flex \$\{msg.role === 'user' \? 'justify-end' : 'justify-start'\} max-w-3xl mx-auto`\}/g,
  "className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} w-full max-w-5xl mx-auto`}"
);
chatCode = chatCode.replace(
  /className="flex justify-start max-w-3xl mx-auto"/g,
  'className="flex justify-start w-full max-w-5xl mx-auto"'
);
chatCode = chatCode.replace(
  /className=\{`px-5 py-3\.5 rounded-\[1\.25rem\] max-w-\[85\%\] shadow-sm \$\{/g,
  "className={`px-5 py-3.5 rounded-[1.25rem] ${msg.role === 'user' ? 'max-w-[85%]' : 'max-w-full w-full'} shadow-sm ${"
);

// 2. Enhance Header UI (remove border, add strong blur, glowing text, etc.)
chatCode = chatCode.replace(
  /className=\{`flex items-center justify-between px-5 pb-4 border-b \$\{isDark \? 'border-white\/10 bg-\[\#090C15\]\/90' : 'border-gray-200 bg-white\/90'\} backdrop-blur-md shadow-sm sticky top-0 z-10`\}/g,
  "className={`flex items-center justify-between px-6 pb-4 border-b ${isDark ? 'border-indigo-500/20 bg-[#090C15]/70' : 'border-indigo-500/20 bg-white/70'} backdrop-blur-3xl shadow-[0_4px_30px_rgba(99,102,241,0.1)] sticky top-0 z-10`}"
);

// Enhance header text (module.name)
chatCode = chatCode.replace(
  /className=\{`font-extrabold text-base leading-tight \$\{isDark \? 'text-white' : 'text-gray-900'\}`\}/g,
  "className={`font-extrabold text-lg leading-tight bg-clip-text text-transparent bg-gradient-to-r ${isDark ? 'from-white to-gray-400' : 'from-gray-900 to-gray-600'}`}"
);

// Enhance header avatar (module.imageUrl)
chatCode = chatCode.replace(
  /<div className="w-10 h-10 rounded-2xl overflow-hidden shadow-sm shrink-0">/g,
  '<div className="w-11 h-11 rounded-2xl overflow-hidden shadow-[0_0_15px_rgba(99,102,241,0.4)] shrink-0 ring-2 ring-indigo-500/30">'
);
chatCode = chatCode.replace(
  /<div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold shadow-sm shrink-0">/g,
  '<div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold shadow-[0_0_15px_rgba(99,102,241,0.4)] shrink-0 ring-2 ring-indigo-500/30">'
);


// 3. Premium glow on chat input boundary (constant)
// Let's modify the form class name
chatCode = chatCode.replace(
  /className=\{`max-w-\[600px\] mx-auto relative flex items-center w-full min-h-\[72px\] \$\{isDark \? 'bg-\[\#2b2d31\]\/70 backdrop-blur-xl border border-white\/10' : 'bg-white\/70 backdrop-blur-xl border border-gray-200'\} px-6 sm:px-8 shadow-\[0_10px_25px_rgba\(0,0,0,0\.08\)\] transition-all duration-300`\}/g,
  "className={`max-w-[700px] mx-auto relative flex items-center w-full min-h-[72px] ${isDark ? 'bg-[#1C2235]/80 border-indigo-500/30' : 'bg-white/80 border-indigo-500/30'} backdrop-blur-2xl border px-6 sm:px-8 shadow-[0_0_30px_rgba(99,102,241,0.25)] ring-1 ring-indigo-500/20 transition-all duration-300`}"
);

fs.writeFileSync('src/components/AIChat.tsx', chatCode);
console.log("Patched");
