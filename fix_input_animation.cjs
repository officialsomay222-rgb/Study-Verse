const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Replace transition-all with transition-colors on the form
code = code.replace(
  '} backdrop-blur-3xl transition-all duration-300 overflow-hidden`}',
  '} backdrop-blur-3xl transition-colors duration-300 overflow-hidden`}'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed input animation");
