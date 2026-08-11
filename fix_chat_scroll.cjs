const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Remove TypewriterMarkdown component definition
const typewriterStart = 'const TypewriterMarkdown: React.FC';
const startIdx = code.indexOf(typewriterStart);
if (startIdx !== -1) {
    const endIdx = code.indexOf('import ReactMarkdown');
    code = code.substring(0, startIdx) + code.substring(endIdx);
}

// 2. Replace usage
code = code.replace(
    '<TypewriterMarkdown text={msg.text} isAi={msg.role === \'model\'} isNew={(msg as any).isNew} onUpdate={scrollToBottom} />',
    '<ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>'
);

// 3. Fix scroll container to prevent pull to refresh
code = code.replace(
    'className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5 scroll-smooth" style={{ WebkitOverflowScrolling: \'touch\' }}>',
    'className="flex-1 overflow-y-auto touch-pan-y overscroll-none overscroll-y-none relative z-10 p-5 pb-32 space-y-5 scroll-smooth" style={{ WebkitOverflowScrolling: \'touch\' }}>'
);

// 4. Also fix top wrapper to have overscroll-none
code = code.replace(
    '<div className="fixed inset-0 z-[100]">',
    '<div className="fixed inset-0 z-[100] overscroll-none touch-none">'
);

// 5. Fix keyboard gap
code = code.replace(
    "paddingBottom: isKeyboardOpen ? '4px' :",
    "paddingBottom: isKeyboardOpen ? '16px' :"
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Patched AIChat fixes");
