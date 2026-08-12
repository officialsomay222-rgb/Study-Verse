const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  'className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5"',
  'className="flex-1 min-h-0 overflow-y-auto relative z-10 p-5 pb-32 space-y-5"'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed flexbox scroll issue");
