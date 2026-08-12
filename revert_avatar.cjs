const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const oldBubble = "            {msg.role === 'model' && (\n              <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border ${isDark ? 'border-white/10' : 'border-black/5'} shadow-sm`}>\n                <ImageWithFallback src={ownerAvatar || ''} alt=\"AI\" fallbackText=\"AI\" className=\"w-full h-full object-cover\" />\n              </div>\n            )}\n            <div className={`px-5 py-3.5 rounded-[1.25rem] ${msg.role === 'user' ? 'max-w-[85%]' : 'max-w-[calc(100%-2.5rem)]'} shadow-sm ${";

const newBubble = "            <div className={`px-5 py-3.5 rounded-[1.25rem] ${msg.role === 'user' ? 'max-w-[85%]' : 'max-w-full w-full'} shadow-sm ${";

code = code.replace(oldBubble, newBubble);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Reverted avatar");
