const fs = require('fs');

let chatCode = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Increase background blur
chatCode = chatCode.replace(
  'backdrop-blur-md"',
  'backdrop-blur-3xl"'
);
chatCode = chatCode.replace(
  'backdrop-blur-md"',
  'backdrop-blur-3xl"'
);

// 2. Make AI bubble transparent
chatCode = chatCode.replace(
  "msg.role === 'user'\n                ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rounded-br-sm'\n                : isDark\n                  ? 'bg-[#1C2235] text-gray-100 rounded-bl-sm border border-[#2A3441]'\n                  : 'bg-white border border-gray-100 text-gray-800 rounded-bl-sm'",
  "msg.role === 'user'\n                ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rounded-br-sm'\n                : isDark\n                  ? 'bg-transparent text-gray-100 !shadow-none !px-2'\n                  : 'bg-transparent text-gray-900 !shadow-none !px-2'"
);

// 3. Make loading indicator transparent
chatCode = chatCode.replace(
  "className={`px-5 py-4 rounded-[1.25rem] ${isDark ? 'bg-[#1C2235] border border-[#2A3441]' : 'bg-white border border-gray-100 shadow-sm'} rounded-bl-sm`}",
  "className={`px-5 py-4 ${isDark ? 'bg-transparent' : 'bg-transparent'} rounded-bl-sm`}"
);

fs.writeFileSync('src/components/AIChat.tsx', chatCode);
console.log("Patched UI");
