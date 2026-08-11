const fs = require('fs');

let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Add state for the menu
const stateAnchor = `  const [isLoading, setIsLoading] = useState(false);`;
const stateInjection = `  const [isLoading, setIsLoading] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  
  const clearChat = () => {
    setMessages([{ id: Date.now().toString(), role: 'model', text: \`Hello! I am \${module.name}. I am an advanced AI Study Bot. How can I help you today?\` }]);
    setIsMenuOpen(false);
  };
`;
code = code.replace(stateAnchor, stateInjection);

// 2. Add the dropdown to the three dots
const oldThreeDots = `<button
          className={\`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xl transition-all active:scale-95 \${
            isDark 
              ? 'bg-[#1C2235]/80 text-gray-200 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]' 
              : 'bg-white/80 text-gray-700 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
          }\`}
        >
          <MoreVertical size={22} strokeWidth={2.5} />
        </button>`;

const newThreeDots = `<div className="relative">
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className={\`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xl transition-all active:scale-95 \${
              isDark 
                ? 'bg-[#1C2235]/80 text-gray-200 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]' 
                : 'bg-white/80 text-gray-700 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
            }\`}
          >
            <MoreVertical size={22} strokeWidth={2.5} />
          </button>
          
          {isMenuOpen && (
            <>
              <div 
                className="fixed inset-0 z-40"
                onClick={() => setIsMenuOpen(false)}
              ></div>
              <div className={\`absolute right-0 top-14 w-48 rounded-2xl shadow-xl z-50 overflow-hidden border backdrop-blur-xl \${
                isDark ? 'bg-[#1C2235]/90 border-white/10' : 'bg-white/90 border-gray-200/60'
              }\`}>
                <button 
                  onClick={clearChat}
                  className={\`w-full text-left px-4 py-3 text-sm font-medium transition-colors \${
                    isDark ? 'text-red-400 hover:bg-white/5' : 'text-red-600 hover:bg-red-50'
                  }\`}
                >
                  Clear Chat
                </button>
              </div>
            </>
          )}
        </div>`;

code = code.replace(oldThreeDots, newThreeDots);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Menu patched");
