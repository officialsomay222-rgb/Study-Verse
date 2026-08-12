const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  /'bg-\\[#1C2235\\]\\/80 border border-white\\/10 ring-1 ring-indigo-500\\/30 shadow-\\[0_4px_30px_rgba\\(0,0,0,0\.3\\)\\]' /g,
  "'bg-[#161C2C]/90 border border-white/5 ring-1 ring-white/10 shadow-[0_8px_40px_rgba(0,0,0,0.5)]' "
);
code = code.replace(
  /'bg-white\\/80 border border-indigo-500\\/20 ring-1 ring-indigo-500\\/10 shadow-\\[0_4px_30px_rgba\\(99,102,241,0\.15\\)\\]'/g,
  "'bg-white/90 border border-gray-200/80 ring-1 ring-black/5 shadow-[0_8px_40px_rgba(0,0,0,0.08)]'"
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Updated input styling");
