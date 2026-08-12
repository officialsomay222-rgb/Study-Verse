const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(
  /useEffect\(\(\) => \{\n    window\.scrollTo\(\{ top: 0, behavior: 'smooth' \}\);\n  \}, \[activeTab, activeAIModule\]\);/g,
  `useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);`
);

fs.writeFileSync('src/App.tsx', code);
console.log("Fixed smooth scroll jump");
