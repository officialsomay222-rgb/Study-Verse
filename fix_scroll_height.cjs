const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// The single line scrollHeight will be around 72. So we use > 75 to check for 2 lines.
code = code.replace(
  `borderRadius: (textareaRef.current?.scrollHeight || 0) > 40 ? "24px" : "50px",`,
  `borderRadius: (textareaRef.current?.scrollHeight || 0) > 80 ? "24px" : "50px",`
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Scroll height threshold patched");
