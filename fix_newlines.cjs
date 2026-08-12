const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(/\\n/g, '\n');

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed newlines");
