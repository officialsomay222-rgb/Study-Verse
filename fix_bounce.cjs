const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  "document.body.style.overflow = 'hidden';",
  "// document.body.style.overflow = 'hidden';"
);
code = code.replace(
  "document.body.style.overscrollBehavior = 'none';",
  "// document.body.style.overscrollBehavior = 'none';"
);
code = code.replace(
  "document.body.style.overflow = '';",
  "// document.body.style.overflow = '';"
);
code = code.replace(
  "document.body.style.overscrollBehavior = '';",
  "// document.body.style.overscrollBehavior = '';"
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed bounce by commenting out overflow hidden");
