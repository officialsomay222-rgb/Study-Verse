const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Update message bubbles to have an avatar for the model
const originalBubble = 'className={`flex ${msg.role === \'user\' ? \'justify-end\' : \'justify-start\'} w-full max-w-5xl mx-auto`}>\\n            <div className={`px-5 py-3.5 rounded-[1.25rem] ${msg.role === \'user\' ? \'max-w-[85%]\' : \'max-w-full w-full\'} shadow-sm ${';
const newBubble = 'className={`flex ${msg.role === \\\'user\\\' ? \\\'justify-end\\\' : \\\'justify-start\\\'} w-full max-w-5xl mx-auto items-end gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300`}>\\n            {msg.role === \\\'model\\\' && (\\n              <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border ${isDark ? \\\'border-white/10\\\' : \\\'border-black/5\\\'} shadow-sm`}>\\n                <ImageWithFallback src={ownerAvatar || \\\'\\\'} alt="AI" fallbackText="AI" className="w-full h-full object-cover" />\\n              </div>\\n            )}\\n            <div className={`px-5 py-3.5 rounded-[1.25rem] ${msg.role === \\\'user\\\' ? \\\'max-w-[85%]\\\' : \\\'max-w-[calc(100%-2.5rem)]\\\'} shadow-sm ${';

// We need to use regex
code = code.replace(/className=\{\`flex \$\{msg.role === 'user' \? 'justify-end' : 'justify-start'\} w-full max-w-5xl mx-auto\`\}>\n            <div className=\{\`px-5 py-3\.5 rounded-\[1\.25rem\] \$\{msg.role === 'user' \? 'max-w-\[85\%\]' : 'max-w-full w-full'\} shadow-sm \$\{/g, newBubble.replace(/\\n/g, '\\n').replace(/\\'/g, "'"));

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Enhanced UI");
