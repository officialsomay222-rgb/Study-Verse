const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Change background transparency
code = code.replace(
  /\$\{isDark \? 'bg-\[\#090C15\]' \: 'bg-white'\}/,
  "${isDark ? 'bg-[#090C15]/80 backdrop-blur-sm' : 'bg-white/80 backdrop-blur-sm'}"
);

// 2. Remove owner icon
code = code.replace(/      \{\/\* Background Owner Icon \*\/\}[\s\S]*?<\/div>\n      <\/div>/, '');

// 3. Change shockwave start position
code = code.replace(
  'const yPos = 1.0 - (128 / window.innerHeight);',
  'const yPos = 0.9;'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
