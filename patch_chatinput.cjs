const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Add showAura state and timeout
const hooksInsert = `  const [input, setInput] = useState('');`;
const hooksReplace = `  const [input, setInput] = useState('');
  const [showAura, setShowAura] = useState(false);`;

code = code.replace(hooksInsert, hooksReplace);

const effectInsert = `        webGLRef.current.triggerShockwave(0.5, yPos);
      }`;
const effectReplace = `        webGLRef.current.triggerShockwave(0.5, yPos);
      }
      setTimeout(() => setShowAura(true), 1200);`;
code = code.replace(effectInsert, effectReplace);


// 2. Wrap form in a relative container to hold the aura, and patch form theme
const formRegex = /<form[\s\S]*?<\/form>/;
const oldForm = code.match(formRegex)[0];

const newForm = `<div className="w-full max-w-[600px] mx-auto relative flex flex-col items-center">
          {/* Gemini Aura Effect */}
          <div className={\`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[160px] bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 rounded-full blur-[60px] pointer-events-none transition-all duration-[2000ms] ease-out \${showAura ? 'opacity-30 scale-100' : 'opacity-0 scale-50'}\`} />

          <form 
            style={{ 
              pointerEvents: "auto", 
              borderRadius: (textareaRef.current?.scrollHeight || 0) > 80 ? "24px" : "50px",
            }}
            onSubmit={(e) => { e.preventDefault(); handleSend(e); }} 
            className={\`w-full relative flex items-end min-h-[72px] \${
              isDark ? 'bg-[#1C2235]/90 border border-indigo-500/30 ring-1 ring-indigo-500/20' : 'bg-white/95 border border-indigo-500/30 ring-1 ring-indigo-500/20'
            } backdrop-blur-3xl shadow-[0_0_30px_rgba(99,102,241,0.15)] transition-all duration-300 overflow-hidden\`}
          >
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (input.trim() && !isLoading) handleSend(e as any);
                }
              }}
              placeholder="Ask anything..."
              disabled={isLoading}
              rows={1}
              style={{ minHeight: '72px' }}
              className={\`flex-1 bg-transparent border-none outline-none text-[18px] sm:text-[20px] font-normal \${
                isDark ? 'text-[#e3e3e3] placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-500'
              } py-[22px] pl-8 pr-16 resize-none overflow-y-auto max-h-[140px]\`}
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className={\`absolute right-3 bottom-[12px] w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                input.trim() && !isLoading
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md hover:opacity-90'
                  : 'bg-transparent text-gray-500'
              }\`}
            >
              <ArrowUp size={24} strokeWidth={2.5} />
            </button>
          </form>
        </div>`;

code = code.replace(oldForm, newForm);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("ChatInput and Aura patched");
