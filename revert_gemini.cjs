const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Remove Gemini Diamond and Ready Text
const diamondStart = '{/* Gemini Diamond and Ready Text */}';
const diamondIdx = code.indexOf(diamondStart);
if (diamondIdx !== -1) {
    const blockEndStr = '</h3>\n        </div>';
    const blockEndIdx = code.indexOf(blockEndStr, diamondIdx) + blockEndStr.length;
    code = code.slice(0, diamondIdx) + code.slice(blockEndIdx);
}

// 2. Fix the Form to revert to just the aura and the simple Pill/Rectangle
const startFormSearch = '{/* Deep Blue Bottom Aura from Gemini */}';
let formStartIdx = code.indexOf(startFormSearch);
let formEndIdx = code.indexOf('</div>\n        </div>', formStartIdx) + 6; // end of the relative flex column 

let oldBlock = code.slice(formStartIdx, formEndIdx);

let newBlock = `{/* Deep Blue Bottom Aura Effect */}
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
            className={\`max-w-[600px] mx-auto relative flex items-end w-full min-h-[72px] \${
              isDark ? 'bg-[#2b2d31]' : 'bg-white'
            } shadow-[0_10px_25px_rgba(0,0,0,0.08)] transition-all duration-300 overflow-hidden\`}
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
              placeholder="Search"
              disabled={isLoading}
              rows={1}
              style={{ minHeight: '72px' }}
              className={\`flex-1 bg-transparent border-none outline-none text-[20px] sm:text-[24px] font-normal \${
                isDark ? 'text-[#e3e3e3] placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-500'
              } py-5 pl-8 pr-16 resize-none overflow-y-auto max-h-[140px]\`}
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className={\`absolute right-3 bottom-[12px] w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                input.trim() && !isLoading
                  ? (isDark ? 'bg-white text-[#2b2d31] shadow-md hover:bg-gray-200' : 'bg-gray-900 text-white shadow-md hover:bg-gray-800')
                  : 'bg-transparent text-gray-500'
              }\`}
            >
              <ArrowUp size={24} strokeWidth={2.5} />
            </button>
          </form>
        </div>`;

code = code.replace(oldBlock, newBlock);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Reverted Gemini additions while keeping the aura.");
