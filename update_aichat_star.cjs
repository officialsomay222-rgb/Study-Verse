const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Import ParticleStar
code = code.replace(
  "import { ImageWithFallback } from './ImageWithFallback';",
  "import { ImageWithFallback } from './ImageWithFallback';\nimport { ParticleStar } from './ParticleStar';"
);

// Inject ParticleStar behind the form
const formStart = '{/* Deep Blue Bottom Aura Effect */}';
const formIdx = code.indexOf(formStart);

const injection = `{/* Deep Blue Bottom Aura Effect */}
          <div 
            className={\`absolute bottom-[-50px] left-1/2 -translate-x-1/2 w-[250%] h-[350px] bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] \${isDark ? 'from-[#0A4BBF]/25 via-[#0A4BBF]/5' : 'from-[#0A4BBF]/10 via-[#0A4BBF]/0'} to-transparent pointer-events-none transition-all duration-[1200ms] ease-out \${showAura ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-[100px] scale-95'}\`} 
            style={{ zIndex: -1 }}
          />
          
          <ParticleStar show={showAura} isDark={isDark} />
`;

code = code.replace(
  `{/* Deep Blue Bottom Aura Effect */}
          <div 
            className={\`absolute bottom-[-50px] left-1/2 -translate-x-1/2 w-[250%] h-[350px] bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] \${isDark ? 'from-[#0A4BBF]/25 via-[#0A4BBF]/5' : 'from-[#0A4BBF]/10 via-[#0A4BBF]/0'} to-transparent pointer-events-none transition-all duration-[1200ms] ease-out \${showAura ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-[100px] scale-95'}\`} 
            style={{ zIndex: -1 }}
          />`,
  injection
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched ParticleStar into AIChat");
