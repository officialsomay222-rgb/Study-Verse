const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// We want to separate the backdrop blur into a separate fixed inset-0 div.
code = code.replace(
  '<div className={`fixed top-0 left-0 w-full z-[100] flex flex-col transition-all duration-300 ${isDark ? "bg-black/30 backdrop-blur-md" : "bg-black/20 backdrop-blur-md"}`} style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}>',
  '<div className="fixed inset-0 z-[100]">\n      <div className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-black/30 backdrop-blur-md" : "bg-black/20 backdrop-blur-md"}`}></div>\n      <div className="absolute top-0 left-0 w-full flex flex-col transition-all duration-300" style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}>'
);

// Close the extra div at the end
code = code.replace(
  '      </div>\n    </>\n  );\n};',
  '      </div>\n    </div>\n    </>\n  );\n};'
);

// We should also make sure WebGL canvas doesn't resize with the viewport.
// Wait, WebGLCanvas is already absolute top-0 left-0 w-screen h-[100lvh].
// Let's also stop the messages container from scrolling the body.

fs.writeFileSync('src/components/AIChat.tsx', code);
