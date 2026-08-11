const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

const oldForm = `        <form 
          style={{ pointerEvents: "auto", borderRadius: input.length > 40 ? "24px" : "50px" }}
          onSubmit={handleSend} 
          className={\`max-w-[700px] mx-auto relative flex items-center w-full min-h-[72px] \${isDark ? 'bg-[#1C2235]/80 border-indigo-500/30' : 'bg-white/80 border-indigo-500/30'} backdrop-blur-2xl border px-6 sm:px-8 shadow-[0_0_30px_rgba(99,102,241,0.25)] ring-1 ring-indigo-500/20 transition-all duration-300\`}
          
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message..."
            disabled={isLoading}
            className={\`w-full bg-transparent border-none outline-none text-[20px] sm:text-[24px] font-normal \${isDark ? 'text-[#e3e3e3] placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-400'} pr-12\`}
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className={\`absolute right-3 sm:right-4 w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 \${
              input.trim() && !isLoading
                ? 'bg-indigo-600 text-white shadow-md hover:bg-indigo-700'
                : 'bg-transparent text-gray-500'
            }\`}
          >
            <ArrowUp size={24} strokeWidth={2.5} className="" />
          </button>
        </form>`;

const newForm = `        <form 
          style={{ pointerEvents: "auto", borderRadius: input.length > 40 ? "24px" : "50px" }}
          onSubmit={handleSend} 
          className={\`max-w-[700px] mx-auto relative flex items-center gap-2 w-full min-h-[64px] sm:min-h-[72px] \${isDark ? 'bg-[#1C2235]/90 border-indigo-500/30' : 'bg-white/90 border-indigo-500/30'} backdrop-blur-2xl border pl-2 pr-2 shadow-[0_0_30px_rgba(99,102,241,0.2)] ring-1 ring-indigo-500/20 transition-all duration-300\`}
        >
          <button type="button" className={\`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 transition-all \${isDark ? 'text-gray-400 hover:text-gray-200 hover:bg-white/5' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'}\`}>
            <Paperclip size={22} strokeWidth={2} />
          </button>
          
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message"
            disabled={isLoading}
            className={\`flex-1 bg-transparent border-none outline-none text-[17px] sm:text-[19px] font-normal \${isDark ? 'text-white placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-500'} py-2\`}
          />

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className={\`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 \${
              input.trim() && !isLoading
                ? 'bg-[#007AFF] text-white shadow-md hover:bg-blue-600'
                : 'bg-transparent text-gray-500'
            }\`}
          >
            <ArrowUp size={24} strokeWidth={2.5} />
          </button>
        </form>`;

code = code.replace(oldForm, newForm);
fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched form");
