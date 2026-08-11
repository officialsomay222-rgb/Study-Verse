const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Add Plus and Mic to imports
code = code.replace(
  "import { ArrowUp, User, Bot, X, ArrowLeft, MoreVertical } from 'lucide-react';",
  "import { ArrowUp, User, Bot, X, ArrowLeft, MoreVertical, Plus, Mic } from 'lucide-react';"
);

// Replace the new block again
let startSearch = '<div className="w-full max-w-[700px] mx-auto relative flex flex-col items-center">';
let startIdx = code.indexOf(startSearch);
let formEnd = code.indexOf('</form>', startIdx) + 7;
let oldBlockEnd = code.indexOf('</div>', formEnd) + 6;

let oldBlock = code.substring(startIdx, oldBlockEnd);

let newBlock = `<div className="w-full max-w-[700px] mx-auto relative flex flex-col items-center">
          {/* Deep Blue Bottom Aura from Gemini */}
          <div 
            className={\`absolute bottom-[-50px] left-1/2 -translate-x-1/2 w-[250%] h-[350px] bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] \${isDark ? 'from-[#0A4BBF]/25 via-[#0A4BBF]/5' : 'from-[#0A4BBF]/10 via-[#0A4BBF]/0'} to-transparent pointer-events-none transition-all duration-[1200ms] ease-out \${showAura ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-[100px] scale-95'}\`} 
            style={{ zIndex: -1 }}
          />

          <form 
            style={{ 
              pointerEvents: "auto", 
              borderRadius: (textareaRef.current?.scrollHeight || 0) > 80 ? "24px" : "50px",
            }}
            onSubmit={(e) => { e.preventDefault(); handleSend(e); }} 
            className={\`w-full relative flex items-end min-h-[72px] \${
              isDark ? 'bg-[#1e1f22]' : 'bg-white'
            } shadow-[0_4px_20px_rgba(0,0,0,0.15)] transition-all duration-300 overflow-hidden px-2\`}
          >
            {/* Plus Icon (Left) */}
            <button
              type="button"
              className={\`w-[48px] h-[48px] mb-[12px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                isDark ? 'text-[#e3e3e3] hover:bg-white/10' : 'text-gray-600 hover:bg-gray-100'
              }\`}
            >
              <Plus size={28} strokeWidth={2} />
            </button>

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
              placeholder="Ask Gemini"
              disabled={isLoading}
              rows={1}
              style={{ minHeight: '72px' }}
              className={\`flex-1 bg-transparent border-none outline-none text-[18px] sm:text-[20px] font-normal \${
                isDark ? 'text-[#e3e3e3] placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-500'
              } py-[22px] px-2 resize-none overflow-y-auto max-h-[140px]\`}
            />

            {/* Mic and Action Buttons (Right) */}
            <div className="flex items-center gap-1 mb-[12px]">
              <button
                type="button"
                className={\`w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                  isDark ? 'text-[#e3e3e3] hover:bg-white/10' : 'text-gray-600 hover:bg-gray-100'
                }\`}
              >
                <Mic size={24} strokeWidth={2} />
              </button>
              
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className={\`w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                  input.trim() && !isLoading
                    ? 'bg-[#1C69FF] text-white shadow-md hover:opacity-90'
                    : isDark ? 'bg-[#2b2d31] text-[#8f9298]' : 'bg-gray-100 text-gray-400'
                }\`}
              >
                <ArrowUp size={24} strokeWidth={2.5} />
              </button>
            </div>
          </form>
        </div>`;

code = code.replace(oldBlock, newBlock);
fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched Gemini exact icons");
