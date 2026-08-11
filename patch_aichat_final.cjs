const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Blurry background
code = code.replace(
  /\$\{isDark \? 'bg-black\/20' \: 'bg-black\/10'\}/,
  "${isDark ? 'bg-black/30 backdrop-blur-md' : 'bg-black/20 backdrop-blur-md'}"
);

// 2. Header padding for status bar
code = code.replace(
  /<div className=\{\`flex items-center justify-between px-5 py-4 border-b/g,
  `<div \n        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}\n        className={\`flex items-center justify-between px-5 pb-4 border-b`
);

// 3. Bottom padding for navigation bar
code = code.replace(
  /<div className="absolute bottom-0 left-0 right-0 p-4 pb-6 mb-safe z-20 pointer-events-none">/,
  `<div \n        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}\n        className="absolute bottom-0 left-0 right-0 p-4 z-20 pointer-events-none">`
);

fs.writeFileSync('src/components/AIChat.tsx', code);
