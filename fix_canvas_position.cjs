const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// The WebGLCanvas wrapper is:
// <div className="absolute inset-0 w-full h-full z-0 pointer-events-none">
//   <WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />
// </div>

const canvasBlock = `      <div className="absolute inset-0 w-full h-full z-0 pointer-events-none">
        <WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />
        
      </div>`;

// Let's remove it from its current position
code = code.replace(canvasBlock, '');

// And add it right after the background color div
const bgColorDiv = ' className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-[#090C15]" : "bg-[#ffffff]"}`}></div>';
code = code.replace(
  bgColorDiv,
  bgColorDiv + '\n      <div className="absolute inset-0 w-full h-full z-0 pointer-events-none"><WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} /></div>'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Moved WebGLCanvas");
