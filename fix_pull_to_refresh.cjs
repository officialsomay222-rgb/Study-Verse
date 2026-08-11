const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const effectStart = `document.body.style.overflow = 'hidden';`;
const effectEnd = `document.body.style.overflow = '';`;

code = code.replace(
    effectStart,
    `document.body.style.overflow = 'hidden';\n    document.body.style.overscrollBehavior = 'none';`
);

code = code.replace(
    effectEnd,
    `document.body.style.overflow = '';\n      document.body.style.overscrollBehavior = '';`
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed pull to refresh");
