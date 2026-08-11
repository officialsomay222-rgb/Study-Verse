const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
    '<div className="absolute inset-0 w-full h-full flex flex-col">',
    '<div className="absolute top-0 left-0 w-full flex flex-col" style={{ height: viewportHeight ? `${viewportHeight}px` : "100%" }}>'
);

// Let's also check if the WebGLCanvas is still 'absolute inset-0', it should be so it spans the full screen height (including behind keyboard).
code = code.replace(
    '<div className="absolute inset-0 w-full h-full z-0 pointer-events-none">',
    '<div className="absolute inset-0 w-full h-full z-0 pointer-events-none">'
); // no-op if it matches

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched bottom keyboard avoidance");
