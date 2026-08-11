const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// Set bottom palette style
code = code.replace(
  /style=\{\{ bottom: '2px' \}\}/,
  "style={{ bottom: 'max(env(safe-area-inset-bottom), 12px)' }}"
);
fs.writeFileSync('src/App.tsx', code);
