const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Change shockwave start position (yPos)
// If UV coordinates have 0 at bottom and 1 at top, then 0.1 is 10% from bottom.
code = code.replace(
  'const yPos = 0.9;',
  'const yPos = 0.1;'
);

// 2. Make chat input overlay the messages area
code = code.replace(
  '<div className="p-4 pb-6 mb-safe sticky bottom-0 z-10">',
  '<div className="absolute bottom-0 left-0 right-0 p-4 pb-6 mb-safe z-20 pointer-events-none">'
);

// We need to re-enable pointer events for the form so it can be clicked
code = code.replace(
  '<form ',
  '<form \n          style={{ pointerEvents: "auto", borderRadius: input.length > 40 ? "24px" : "50px" }}'
);
// wait, the previous code had a style block: style={{ borderRadius: input.length > 40 ? '24px' : '50px' }}
code = code.replace(
  "style={{ borderRadius: input.length > 40 ? '24px' : '50px' }}",
  ""
);

// 3. Add padding to the bottom of the messages container so the last message isn't hidden
code = code.replace(
  'className="flex-1 overflow-y-auto relative z-10 p-5 space-y-5 scroll-smooth"',
  'className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5 scroll-smooth"'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
