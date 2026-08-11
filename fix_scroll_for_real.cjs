const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Remove overscroll-none and scroll-smooth from the inner scrolling container
code = code.replace(
    'className="flex-1 overflow-y-auto overscroll-none relative z-10 p-5 pb-32 space-y-5 scroll-smooth"',
    'className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5"'
);

// 2. Just to be safe, if it didn't match exactly, replace a simpler version
code = code.replace(
    /className="flex-1 overflow-y-auto.*?"/,
    'className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5"'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched scrolling");
