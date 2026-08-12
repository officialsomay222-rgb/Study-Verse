const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Remove overscroll-none from wrapper
code = code.replace(
  '<div className="fixed inset-0 z-[100] overflow-hidden overscroll-none">',
  '<div className="fixed inset-0 z-[100] overflow-hidden">'
);

// Remove overscroll-y-none from scroll container
code = code.replace(
  '<div ref={scrollContainerRef} className="flex-1 overflow-y-auto overscroll-y-none relative z-10 p-5 pb-32 space-y-5" style={{ WebkitOverflowScrolling: \'touch\' }}>',
  '<div ref={scrollContainerRef} className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5" style={{ WebkitOverflowScrolling: \'touch\', touchAction: \'pan-y\' }}>'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed scrolling");
