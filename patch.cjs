const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(
  '// Name setup modal state',
  `// Sync with Backend API to get live configuration on mount
  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data => {
        if (data.ownerConfig) {
          setOwnerConfig(data.ownerConfig);
          localStorage.setItem('app_owner_config', JSON.stringify(data.ownerConfig));
        }
        if (data.modules && Array.isArray(data.modules)) {
          setModules(data.modules);
          localStorage.setItem('app_modules', JSON.stringify(data.modules));
        }
      })
      .catch(err => console.error("Failed to fetch live config:", err));
  }, []);

  // Name setup modal state`
);
fs.writeFileSync('src/App.tsx', code);
