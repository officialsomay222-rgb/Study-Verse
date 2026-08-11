const fs = require('fs');

// Patch App.tsx for the navigation bar 2px -> 6px
let appCode = fs.readFileSync('src/App.tsx', 'utf-8');
appCode = appCode.replace(
  "bottom: 'calc(env(safe-area-inset-bottom, 24px) + 2px)'",
  "bottom: 'calc(env(safe-area-inset-bottom, 24px) + 6px)'"
);
fs.writeFileSync('src/App.tsx', appCode);

// Patch AIChat.tsx for keyboard gap and white flash
let chatCode = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Calculate isKeyboardOpen
chatCode = chatCode.replace(
  'const webGLRef = useRef<WebGLCanvasRef>(null);',
  'const webGLRef = useRef<WebGLCanvasRef>(null);\n  const isKeyboardOpen = typeof window !== "undefined" && window.innerHeight - viewportHeight > 50;'
);

// 2. Remove transition-all duration-300 from the viewport wrapper to prevent white flash
chatCode = chatCode.replace(
  'className="absolute top-0 left-0 w-full flex flex-col transition-all duration-300" style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}',
  'className="absolute top-0 left-0 w-full flex flex-col" style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}'
);

// 3. Update the paddingBottom logic
chatCode = chatCode.replace(
  "style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}",
  "style={{ paddingBottom: isKeyboardOpen ? '4px' : 'calc(env(safe-area-inset-bottom, 24px) + 6px)' }}"
);

fs.writeFileSync('src/components/AIChat.tsx', chatCode);

console.log("Patched");
