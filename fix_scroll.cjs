const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Add scrollContainerRef
code = code.replace(
  'const textareaRef = useRef<HTMLTextAreaElement>(null);',
  'const textareaRef = useRef<HTMLTextAreaElement>(null);\n  const scrollContainerRef = useRef<HTMLDivElement>(null);'
);

// Replace scrollToBottom logic
code = code.replace(
  "  const scrollToBottom = () => {\n    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });\n  };",
  "  const scrollToBottom = () => {\n    if (scrollContainerRef.current) {\n      scrollContainerRef.current.scrollTo({ top: scrollContainerRef.current.scrollHeight, behavior: 'smooth' });\n    }\n  };"
);

// Attach ref to the scroll container
code = code.replace(
  '<div className="flex-1 overflow-y-auto overscroll-y-none relative z-10 p-5 pb-32 space-y-5" style={{ WebkitOverflowScrolling: \'touch\' }}>',
  '<div ref={scrollContainerRef} className="flex-1 overflow-y-auto overscroll-y-none relative z-10 p-5 pb-32 space-y-5" style={{ WebkitOverflowScrolling: \'touch\' }}>'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed scrollIntoView");
