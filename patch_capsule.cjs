const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const oldCapsuleStart = `<div className={\`flex items-center gap-2 pl-1 pr-5 py-1 rounded-full backdrop-blur-xl transition-all \${`;
const newCapsuleStart = `<div className={\`flex-1 mx-3 flex items-center gap-3 pl-1.5 pr-4 py-1.5 rounded-[24px] backdrop-blur-xl transition-all \${`;

code = code.replace(oldCapsuleStart, newCapsuleStart);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched capsule");
