const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// I will insert it absolute positioned in the center, underneath the messages but fading in and fading out once messages start
// Actually, it can just be placed behind the messages.

let messagesStartSearch = '<div ref={messagesEndRef} />';
let messagesBlockStart = code.lastIndexOf('<div className="flex-1 overflow-y-auto px-4 pt-[100px] pb-32 z-10 scroll-smooth">');

// To do this cleanly, I will add it inside the fixed wrapper with the WebGL Canvas.
let webGLStart = '<WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />';

let replaceWith = `${webGLStart}
        {/* Gemini Diamond and Ready Text */}
        <div className={\`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-6 transition-all duration-1000 delay-300 \${showAura && messages.length <= 1 ? 'opacity-100' : 'opacity-0 scale-95 pointer-events-none'}\`}>
          {/* SVG Diamond */}
          <div className="relative w-12 h-12 animate-pulse">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
              <path d="M12 0C12 6.627 17.373 12 24 12C17.373 12 12 17.373 12 24C12 17.373 6.627 12 0 12C6.627 12 12 6.627 12 0Z" fill="url(#gemini-gradient)"/>
              <defs>
                <linearGradient id="gemini-gradient" x1="0" y1="12" x2="24" y2="12" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#4285F4"/>
                  <stop offset="0.33" stopColor="#9B72CB"/>
                  <stop offset="0.66" stopColor="#D96570"/>
                  <stop offset="1" stopColor="#F4B400"/>
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 bg-white/20 blur-xl rounded-full" />
          </div>
          <h3 className={\`text-3xl font-medium tracking-tight \${isDark ? 'text-white' : 'text-gray-900'}\`}>
            Ready when you are
          </h3>
        </div>`;

code = code.replace(webGLStart, replaceWith);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched ready text and diamond");
