const fs = require('fs');

function patchFile(filepath) {
  let code = fs.readFileSync(filepath, 'utf-8');
  // Replace className="hidden" for file inputs with className="hidden" -> "absolute w-0 h-0 opacity-0"
  // Wait, the line is: className="hidden"
  code = code.replace(
    /className="hidden"/g,
    'className="absolute w-0 h-0 opacity-0 pointer-events-none" tabIndex={-1}'
  );
  fs.writeFileSync(filepath, code);
  console.log("Patched", filepath);
}

patchFile('src/components/NameSetupModal.tsx');
patchFile('src/components/AdminPanel.tsx');

