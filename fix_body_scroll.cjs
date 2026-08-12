const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// We can bring back a safer version of body lock that doesn't cause bounce
code = code.replace(
  "// document.body.style.overflow = 'hidden';",
  ""
);
code = code.replace(
  "// document.body.style.overscrollBehavior = 'none';",
  ""
);
code = code.replace(
  "// document.body.style.overflow = '';",
  ""
);
code = code.replace(
  "// document.body.style.overscrollBehavior = '';",
  ""
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Cleaned up commented code");
