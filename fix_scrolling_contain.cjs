const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  '<div className="fixed inset-0 z-[100] overflow-hidden">',
  '<div className="fixed inset-0 z-[100] overflow-hidden overscroll-contain">'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed overscroll contain");
