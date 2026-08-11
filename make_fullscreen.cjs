const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Make the background completely solid instead of a translucent modal overlay
code = code.replace(
    'className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-[#090C15]/50 backdrop-blur-[40px]" : "bg-[#f4f6f9]/60 backdrop-blur-[40px]"}`}',
    'className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-[#090C15]" : "bg-[#ffffff]"}`}'
);

// 2. Change the container to perfectly fill the space, removing the viewportHeight hack that causes gaps in webviews
code = code.replace(
    '<div className="absolute top-0 left-0 w-full flex flex-col" style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}>',
    '<div className="absolute inset-0 w-full h-full flex flex-col">'
);

// 3. Make WebGLCanvas strictly full screen to its parent
code = code.replace(
    '<div className="fixed top-0 left-0 w-screen h-[100lvh] z-0 pointer-events-none">',
    '<div className="absolute inset-0 w-full h-full z-0 pointer-events-none">'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched to be truly full screen");
