const fs = require('fs');

let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Remove Paperclip import
code = code.replace(
  "import { ArrowUp, User, Bot, X, ArrowLeft, MoreVertical, Paperclip } from 'lucide-react';",
  "import { ArrowUp, User, Bot, X, ArrowLeft, MoreVertical } from 'lucide-react';"
);

// 2. Add textareaRef
const hooksInsert = `  const [input, setInput] = useState('');`;
const hooksReplacement = `  const [input, setInput] = useState('');\n  const textareaRef = useRef<HTMLTextAreaElement>(null);\n\n  useEffect(() => {\n    if (textareaRef.current) {\n      textareaRef.current.style.height = 'auto';\n      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';\n    }\n  }, [input]);\n`;
code = code.replace(hooksInsert, hooksReplacement);

// 3. Replace the form
const oldFormStart = `<form 
          style={{ pointerEvents: "auto", borderRadius: input.length > 40 ? "24px" : "50px" }}
          onSubmit={handleSend} `;
const oldFormEnd = `        </form>`;

// We'll just replace the entire form by finding it.
const formRegex = /<form[\s\S]*?<\/form>/;
const newForm = `<form 
          style={{ pointerEvents: "auto", borderRadius: (textareaRef.current?.scrollHeight || 0) > 40 ? "24px" : "50px" }}
          onSubmit={(e) => { e.preventDefault(); handleSend(e); }} 
          className={\`max-w-[700px] mx-auto relative flex items-end gap-2 w-full min-h-[64px] sm:min-h-[72px] \${isDark ? 'bg-[#1C2235]/90 border-indigo-500/30' : 'bg-white/90 border-indigo-500/30'} backdrop-blur-2xl border p-2 shadow-[0_0_30px_rgba(99,102,241,0.2)] ring-1 ring-indigo-500/20 transition-all duration-300\`}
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
            placeholder="Message"
            disabled={isLoading}
            rows={1}
            className={\`flex-1 bg-transparent border-none outline-none text-[17px] sm:text-[19px] font-normal \${isDark ? 'text-white placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-500'} py-3 px-4 resize-none overflow-y-auto max-h-[120px] self-center\`}
          />

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className={\`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 self-end mb-0.5 sm:mb-1 \${
              input.trim() && !isLoading
                ? 'bg-[#007AFF] text-white shadow-md hover:bg-blue-600'
                : 'bg-transparent text-gray-500'
            }\`}
          >
            <ArrowUp size={24} strokeWidth={2.5} />
          </button>
        </form>`;

code = code.replace(formRegex, newForm);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Form patched");
