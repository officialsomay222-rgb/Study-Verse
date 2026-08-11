const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(
  /style=\{\{ bottom: 'max\\(env\\(safe-area-inset-bottom\\), 12px\\)' \}\}/g,
  "style={{ bottom: 'calc(env(safe-area-inset-bottom, 24px) + 2px)' }}"
);

fs.writeFileSync('src/App.tsx', code);
