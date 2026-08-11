const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const oldFormRegex = /<form[\s\S]*?<\/form>/;

// The user wants max-w-[600px], min-h-[72px], and when it expands it should use 24px radius, otherwise 50px.
// They also want px-8, text-24px, #e3e3e3 color in dark mode, and #2b2d31 bg in dark mode.
const newForm = `<form 
          style={{ 
            pointerEvents: "auto", 
            borderRadius: (textareaRef.current?.scrollHeight || 0) > 40 ? "24px" : "50px",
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
        </form>`;

code = code.replace(oldFormRegex, newForm);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Form patched for user design");
