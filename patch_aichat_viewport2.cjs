const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  "document.body.style.position = 'fixed';",
  "document.body.style.position = 'fixed';\n    document.body.style.top = `-${window.scrollY}px`;"
);

code = code.replace(
  "document.body.style.position = '';",
  "const scrollY = document.body.style.top;\n      document.body.style.position = '';\n      document.body.style.top = '';\n      window.scrollTo(0, parseInt(scrollY || '0') * -1);"
);

fs.writeFileSync('src/components/AIChat.tsx', code);
