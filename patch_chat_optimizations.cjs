const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Add Typewriter Component at the top (after imports)
const typewriterComponent = `
const TypewriterMarkdown: React.FC<{ text: string, isAi: boolean, isNew?: boolean, onUpdate: () => void }> = ({ text, isAi, isNew, onUpdate }) => {
  const [displayedText, setDisplayedText] = useState(isAi && isNew ? '' : text);
  
  useEffect(() => {
    if (!isAi || !isNew) {
      setDisplayedText(text);
      return;
    }
    
    let currentIndex = 0;
    const interval = setInterval(() => {
      // Type 2-3 characters at a time for smooth speed without breaking too much markdown rendering
      if (currentIndex < text.length) {
        currentIndex += Math.floor(Math.random() * 2) + 2;
        if (currentIndex > text.length) currentIndex = text.length;
        setDisplayedText(text.slice(0, currentIndex));
        onUpdate();
      } else {
        clearInterval(interval);
      }
    }, 15);
    
    return () => clearInterval(interval);
  }, [text, isAi, isNew, onUpdate]);

  return <ReactMarkdown remarkPlugins={[remarkGfm]}>{displayedText}</ReactMarkdown>;
};
`;

const importRegex = /import React, {.*?}[^\n]*\n/;
code = code.replace(importRegex, (match) => match + typewriterComponent + '\n');

// 2. Modify Message Interface in types.ts (well, we can just cast it or use any, but let's just use it dynamically or update types.ts)
// Wait, we don't have types.ts here, let's just add it dynamically by ignoring TypeScript error or patching types.ts

// 3. Fix the body style useEffect
const oldEffect = `document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = \`-\${window.scrollY}px\`;
    document.body.style.width = '100%';`;
const newEffect = `document.body.style.overflow = 'hidden';`;
code = code.replace(oldEffect, newEffect);

const oldEffectCleanup = `document.body.style.overflow = '';
      const scrollY = document.body.style.top;
      document.body.style.position = '';
      document.body.style.top = '';
      window.scrollTo(0, parseInt(scrollY || '0') * -1);
      document.body.style.width = '';`;
const newEffectCleanup = `document.body.style.overflow = '';`;
code = code.replace(oldEffectCleanup, newEffectCleanup);

// 4. Update handleSend to mark new AI messages
const oldSetMessagesAI = `const aiMessage: Message = { id: Date.now().toString() + 'ai', role: 'model', text: data.text };
        setMessages(prev => [...prev, aiMessage]);`;
const newSetMessagesAI = `const aiMessage = { id: Date.now().toString() + 'ai', role: 'model', text: data.text, isNew: true } as Message;
        setMessages(prev => [...prev, aiMessage]);`;
code = code.replace(oldSetMessagesAI, newSetMessagesAI);

// 5. Replace standard ReactMarkdown with TypewriterMarkdown in the loop
const oldMarkdown = `<ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>`;
const newMarkdown = `<TypewriterMarkdown text={msg.text} isAi={msg.role === 'model'} isNew={(msg as any).isNew} onUpdate={scrollToBottom} />`;
code = code.replace(oldMarkdown, newMarkdown);

// 6. Fix loading animation to be premium
const oldLoading = `<div className="flex gap-1.5">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
              </div>`;
const newLoading = `<div className="flex items-center gap-1.5 h-6">
                <div className="w-2 h-2 rounded-full bg-indigo-500/80 animate-[bounce_1s_infinite] shadow-[0_0_8px_rgba(99,102,241,0.6)]" style={{ animationDelay: '0s' }}></div>
                <div className="w-2 h-2 rounded-full bg-indigo-500/80 animate-[bounce_1s_infinite] shadow-[0_0_8px_rgba(99,102,241,0.6)]" style={{ animationDelay: '0.2s' }}></div>
                <div className="w-2 h-2 rounded-full bg-indigo-500/80 animate-[bounce_1s_infinite] shadow-[0_0_8px_rgba(99,102,241,0.6)]" style={{ animationDelay: '0.4s' }}></div>
              </div>`;
code = code.replace(oldLoading, newLoading);

// 7. Add WebkitOverflowScrolling: 'touch' to the scrollable container for better mobile scrolling
const oldScrollContainer = `className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5 scroll-smooth"`;
const newScrollContainer = `className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5 scroll-smooth" style={{ WebkitOverflowScrolling: 'touch' }}`;
code = code.replace(oldScrollContainer, newScrollContainer);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched AIChat optimisations");
