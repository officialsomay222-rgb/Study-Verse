const fs = require('fs');
let code = fs.readFileSync('src/components/NameSetupModal.tsx', 'utf-8');

// Increase limit to 20MB
code = code.replace(
  'if (file.size > 5 * 1024 * 1024) {',
  'if (file.size > 20 * 1024 * 1024) {'
);
code = code.replace(
  "alert('Selected image size is too large. Please select a photo under 5MB.');",
  "alert('Selected image size is too large. Please select a photo under 20MB.');"
);

fs.writeFileSync('src/components/NameSetupModal.tsx', code);
