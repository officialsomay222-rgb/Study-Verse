const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Update Props
code = code.replace(
  '  userAvatar: string;\n}',
  '  userAvatar: string;\n  ownerAvatar: string;\n}'
);

code = code.replace(
  'export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar }) => {',
  'export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar, ownerAvatar }) => {'
);

// Add style for shockwave
const styleBlock = `
  <style>{` + "\`" + `
    @keyframes shockwave {
      0% {
        transform: scale(1);
        opacity: 0.8;
      }
      100% {
        transform: scale(3.5);
        opacity: 0;
      }
    }
    .shockwave-orb {
      animation: shockwave 3.33s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }
    .shockwave-orb-delayed {
      animation: shockwave 3.33s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      animation-delay: 1.66s;
    }
  ` + "\`" + `}</style>
`;

code = code.replace('return (', 'return (\\n    <>' + styleBlock);
code = code.replace('</div>\n  );\n};', '</div>\n    </>\n  );\n};');

// Add the owner icon background
const ownerIconBg = `
      {/* Background Owner Icon with Shockwave */}
      <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-0 pointer-events-none flex items-center justify-center">
        <div className="absolute w-16 h-16 rounded-full border-2 border-indigo-500/50 shockwave-orb"></div>
        <div className="absolute w-16 h-16 rounded-full border-2 border-purple-500/50 shockwave-orb-delayed"></div>
        <div className="relative w-16 h-16 rounded-full p-1 bg-gradient-to-tr from-indigo-500 to-purple-500 shadow-lg shadow-indigo-500/20">
          <ImageWithFallback src={ownerAvatar} alt="Owner" fallbackText="O" className="w-full h-full rounded-full object-cover border-2 border-[#111623]" />
        </div>
      </div>
`;

code = code.replace(
  '<div className="flex-1 overflow-y-auto',
  ownerIconBg + '\\n      <div className="flex-1 overflow-y-auto relative z-10'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
