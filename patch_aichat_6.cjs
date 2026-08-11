const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Make the outer overlay completely transparent, or very faint
code = code.replace(
  /\$\{isDark \? 'bg-\[\#090C15\]\/40' \: 'bg-white\/40'\}/,
  "${isDark ? 'bg-black/20' : 'bg-black/10'}"
);

// Make the form slightly transparent
code = code.replace(
  /\$\{isDark \? 'bg-\[\#2b2d31\]' \: 'bg-white border border-gray-200'\}/,
  "${isDark ? 'bg-[#2b2d31]/70 backdrop-blur-xl border border-white/10' : 'bg-white/70 backdrop-blur-xl border border-gray-200'}"
);

fs.writeFileSync('src/components/AIChat.tsx', code);
