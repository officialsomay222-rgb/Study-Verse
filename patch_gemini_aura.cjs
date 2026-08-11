const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const oldFormStart = /{[\s\S]*Gemini Aura Effect[\s\S]*?<\/form>\s*<\/div>/;

const newFormSection = `{/* Deep Blue Bottom Aura from Gemini */}
      <div 
        className={\`fixed bottom-0 left-0 w-full h-[60vh] bg-gradient-to-t \${isDark ? 'from-[#0A4BBF]/20 via-[#0A4BBF]/5' : 'from-[#0A4BBF]/10 via-[#0A4BBF]/0'} to-transparent pointer-events-none transition-all duration-[2000ms] ease-out \${showAura ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-32'}\`} 
        style={{ zIndex: 1 }}
      />

      <div 
        style={{ paddingBottom: isKeyboardOpen ? '4px' : 'calc(env(safe-area-inset-bottom, 24px) + 6px)' }}
        className="absolute bottom-0 left-0 right-0 p-4 z-20 pointer-events-none">
        
        <div className="w-full max-w-[700px] mx-auto relative flex flex-col items-center">
          <form 
            style={{ 
              pointerEvents: "auto", 
              borderRadius: (textareaRef.current?.scrollHeight || 0) > 80 ? "24px" : "50px",
            }}
            onSubmit={(e) => { e.preventDefault(); handleSend(e); }} 
            className={\`w-full relative flex items-end min-h-[72px] \${
              isDark ? 'bg-[#1e1f22]' : 'bg-white'
            } shadow-[0_4px_20px_rgba(0,0,0,0.15)] transition-all duration-300 overflow-hidden\`}
          >
            {/* Optional Plus Icon on the left like Gemini (We'll use standard layout for now, just text area) */}
            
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
              } py-[22px] pl-8 pr-16 resize-none overflow-y-auto max-h-[140px]\`}
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className={\`absolute right-3 bottom-[12px] w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
                input.trim() && !isLoading
                  ? 'bg-blue-600 text-white shadow-md hover:opacity-90'
                  : 'bg-transparent text-gray-500'
              }\`}
            >
              <ArrowUp size={24} strokeWidth={2.5} />
            </button>
          </form>
        </div>`;

// Since I have to replace everything from { /* Gemini Aura Effect */ to </form> </div> 
// I need to properly target the existing block.

let oldBlockStart = code.indexOf('<div className="w-full max-w-[600px] mx-auto relative flex flex-col items-center">');
let formEnd = code.indexOf('</form>', oldBlockStart) + 7;
let oldBlockEnd = code.indexOf('</div>', formEnd) + 6;

let oldBlock = code.substring(oldBlockStart, oldBlockEnd);

let newBlock = `<div className="w-full max-w-[700px] mx-auto relative flex flex-col items-center">
          {/* Deep Blue Bottom Aura from Gemini */}
          <div 
            className={\`absolute bottom-[-100px] left-1/2 -translate-x-1/2 w-[200%] h-[300px] bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] \${isDark ? 'from-blue-600/20 via-blue-900/5' : 'from-blue-500/10 via-blue-500/0'} to-transparent pointer-events-none transition-all duration-[1500ms] ease-out \${showAura ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-32 scale-90'}\`} 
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
            } shadow-[0_4px_20px_rgba(0,0,0,0.15)] transition-all duration-300 overflow-hidden\`}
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
              placeholder="Ask Gemini"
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
                  ? 'bg-[#1C69FF] text-white shadow-md hover:opacity-90'
                  : 'bg-transparent text-[#8f9298]'
              }\`}
            >
              <ArrowUp size={24} strokeWidth={2.5} />
            </button>
          </form>
        </div>`;

code = code.replace(oldBlock, newBlock);
fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched exact aura and input");
