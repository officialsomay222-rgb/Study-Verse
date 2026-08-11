const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

let startSearch = '<form ';
let endSearch = '</form>';

let formStart = code.indexOf(startSearch, code.indexOf('Deep Blue Bottom Aura Effect'));
let formEnd = code.indexOf(endSearch, formStart) + endSearch.length;

let oldForm = code.substring(formStart, formEnd);

let newForm = `<form 
            style={{ 
              pointerEvents: "auto", 
              borderRadius: (textareaRef.current?.scrollHeight || 0) > 80 ? "24px" : "50px",
            }}
            onSubmit={(e) => { e.preventDefault(); handleSend(e); }} 
            className={\`max-w-[600px] mx-auto relative flex items-end w-full min-h-[72px] \${
              isDark 
                ? 'bg-[#1C2235]/80 border border-white/10 ring-1 ring-indigo-500/30 shadow-[0_4px_30px_rgba(0,0,0,0.3)]' 
                : 'bg-white/80 border border-indigo-500/20 ring-1 ring-indigo-500/10 shadow-[0_4px_30px_rgba(99,102,241,0.15)]'
            } backdrop-blur-3xl transition-all duration-300 overflow-hidden\`}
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
                isDark ? 'text-white placeholder:text-gray-400' : 'text-gray-900 placeholder:text-gray-500'
              } py-[22px] pl-8 pr-16 resize-none overflow-y-auto max-h-[140px]\`}
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className={\`absolute right-3 bottom-[12px] w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                input.trim() && !isLoading
                  ? 'bg-indigo-600 text-white shadow-[0_0_15px_rgba(79,70,229,0.4)] hover:bg-indigo-500'
                  : 'bg-transparent text-gray-500'
              }\`}
            >
              <ArrowUp size={24} strokeWidth={2.5} />
            </button>
          </form>`;

code = code.replace(oldForm, newForm);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched chat input theme");
