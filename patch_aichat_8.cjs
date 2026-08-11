const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Change the WebGLCanvas container to fixed so it doesn't resize with the keyboard
code = code.replace(
  '<div className="absolute inset-0 z-0 pointer-events-none">',
  '<div className="fixed top-0 left-0 w-screen h-[100lvh] z-0 pointer-events-none">'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
