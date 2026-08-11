const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Add body scroll lock effect
const effectCode = `
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);
`;

code = code.replace(
  '  useEffect(() => {\n    scrollToBottom();\n  }, [messages]);',
  '  useEffect(() => {\n    scrollToBottom();\n  }, [messages]);\n' + effectCode
);

fs.writeFileSync('src/components/AIChat.tsx', code);
