const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Add a state for viewport height
if (!code.includes('viewportHeight')) {
  code = code.replace(
    'const messagesEndRef = useRef<HTMLDivElement>(null);',
    'const messagesEndRef = useRef<HTMLDivElement>(null);\n  const [viewportHeight, setViewportHeight] = useState(typeof window !== "undefined" ? window.innerHeight : 0);'
  );
  
  const effectCode = `
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.width = '100%';
    
    const handleResize = () => {
      if (window.visualViewport) {
        setViewportHeight(window.visualViewport.height);
      } else {
        setViewportHeight(window.innerHeight);
      }
    };
    
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
      handleResize();
    } else {
      window.addEventListener('resize', handleResize);
      handleResize();
    }
    
    return () => {
      document.body.style.overflow = '';
      document.body.style.position = '';
      document.body.style.width = '';
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      } else {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, []);
`;
  
  code = code.replace(
    /  useEffect\(\(\) => \{\n    document\.body\.style\.overflow = 'hidden';\n    return \(\) => \{\n      document\.body\.style\.overflow = '';\n    \};\n  \}, \[\]\);/g,
    effectCode
  );
  
  // Use viewport height for the fixed container
  code = code.replace(
    /className=\{\`fixed inset-0 z-\[100\] flex flex-col transition-all duration-300 \$\{isDark \? 'bg-black\/30 backdrop-blur-md' : 'bg-black\/20 backdrop-blur-md'\}\`\}/g,
    'className={`fixed top-0 left-0 w-full z-[100] flex flex-col transition-all duration-300 ${isDark ? "bg-black/30 backdrop-blur-md" : "bg-black/20 backdrop-blur-md"}`} style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}'
  );

  fs.writeFileSync('src/components/AIChat.tsx', code);
  console.log("Patched");
}
