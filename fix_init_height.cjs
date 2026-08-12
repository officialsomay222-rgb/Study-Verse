const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  'const [viewportHeight, setViewportHeight] = useState(typeof window !== "undefined" ? window.innerHeight : 0);',
  'const [viewportHeight, setViewportHeight] = useState(typeof window !== "undefined" ? (window.visualViewport ? window.visualViewport.height : window.innerHeight) : 0);'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed init height");
