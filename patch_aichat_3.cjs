const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Add WebGLCanvas import
code = code.replace(
  "import { ArrowUp,  User, Bot, X } from 'lucide-react';",
  "import { ArrowUp,  User, Bot, X } from 'lucide-react';\nimport { WebGLCanvas, WebGLCanvasRef } from './WebGLCanvas';"
);

// Remove the CSS block
code = code.replace(/<style>\{`[\s\S]*?`\}<\/style>/, '');

// Inside component, add ref and useEffect
code = code.replace(
  '  const messagesEndRef = useRef<HTMLDivElement>(null);',
  `  const messagesEndRef = useRef<HTMLDivElement>(null);
  const webGLRef = useRef<WebGLCanvasRef>(null);

  useEffect(() => {
    // Trigger shockwave after a tiny delay to ensure canvas is ready
    const timer = setTimeout(() => {
      if (webGLRef.current) {
        // center bottom relative to screen: x=0.5, y=0.85 (approx for bottom-32)
        const yPos = 1.0 - (128 / window.innerHeight);
        webGLRef.current.triggerShockwave(0.5, yPos);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, []);`
);

// Add WebGLCanvas component and update the owner icon div
const newOwnerBg = `      <div className="absolute inset-0 z-0 pointer-events-none">
        <WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />
      </div>
      
      {/* Background Owner Icon */}
      <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-0 pointer-events-none flex items-center justify-center">
        <div className="relative w-16 h-16 rounded-full p-1 bg-gradient-to-tr from-indigo-500 to-purple-500 shadow-lg shadow-indigo-500/20">
          <ImageWithFallback src={ownerAvatar} alt="Owner" fallbackText="O" className="w-full h-full rounded-full object-cover border-2 border-[#111623]" />
        </div>
      </div>`;

code = code.replace(/      {?\/\* Background Owner Icon with Shockwave \*\/}?\n      <div className="fixed bottom-32 left-1\/2[\s\S]*?<\/div>\n      <\/div>/, newOwnerBg);

// Make the AIChat background slightly transparent so we can see the background if we want, but it says fixed inset-0 bg-[#090C15]
// Wait, if AIChat covers the whole screen, WebGLCanvas inside it will cover it.
// That is fine. We placed WebGLCanvas inside AIChat at z-0, and the rest is relative z-10.
// BUT we need to make AIChat's root div background transparent, OR WebGLCanvas will be on top of the background.
// `fixed inset-0 z-[100] flex flex-col transition-all duration-300 ${isDark ? 'bg-[#090C15]' : 'bg-white'}`
// It already has a background. So WebGLCanvas inside it will be visible because it's rendered on top of the root div background, but below the chat messages.

fs.writeFileSync('src/components/AIChat.tsx', code);
