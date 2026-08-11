const fs = require('fs');
let chatCode = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');
chatCode = chatCode.replace(
  'body: JSON.stringify({',
  'body: JSON.stringify({\n          userName: userName,'
);
fs.writeFileSync('src/components/AIChat.tsx', chatCode);
