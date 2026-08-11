const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const importIdx = code.indexOf('import React');
if (importIdx > 0) {
    code = code.slice(importIdx);
}

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed syntax error");
