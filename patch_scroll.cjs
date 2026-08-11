const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

const hookInsert = `  const [activeAIModule, setActiveAIModule] = useState<AppModule | null>(null);`;
const hookReplace = `  const [activeAIModule, setActiveAIModule] = useState<AppModule | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab, activeAIModule]);`;

code = code.replace(hookInsert, hookReplace);

fs.writeFileSync('src/App.tsx', code);
console.log("Scroll patched");
