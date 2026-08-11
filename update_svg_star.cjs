const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Ensure the Diamond SVG has the gradient set correctly for the exact Gemini look
const newDiamondSvg = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_15px_rgba(66,133,244,0.6)]">
              <path d="M12 0C12 6.627 17.373 12 24 12C17.373 12 12 17.373 12 24C12 17.373 6.627 12 0 12C6.627 12 12 6.627 12 0Z" fill="url(#gemini-gradient)"/>
              <defs>
                <linearGradient id="gemini-gradient" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#4285F4"/>
                  <stop offset="0.33" stopColor="#9B72CB"/>
                  <stop offset="0.66" stopColor="#D96570"/>
                  <stop offset="1" stopColor="#F4B400"/>
                </linearGradient>
              </defs>
            </svg>`;

code = code.replace(/<svg viewBox="0 0 24 24" fill="none"[\s\S]*?<\/svg>/, newDiamondSvg);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Updated SVG Star");
