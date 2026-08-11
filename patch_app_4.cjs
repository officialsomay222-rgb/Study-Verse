const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

if (code.includes("bottom: 'max(env(safe-area-inset-bottom), 12px)'")) {
  code = code.replace(
    "style={{ bottom: 'max(env(safe-area-inset-bottom), 12px)' }}",
    "style={{ bottom: 'calc(env(safe-area-inset-bottom, 24px) + 2px)' }}"
  );
  fs.writeFileSync('src/App.tsx', code);
  console.log("Patched");
} else {
  console.log("Not found");
}
