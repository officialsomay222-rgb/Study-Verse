const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

// 1. Remove top-level vite import
code = code.replace(
  'import { createServer as createViteServer } from "vite";\n',
  ''
);

// 2. Add dynamic import to startServer
code = code.replace(
  '    const vite = await createViteServer({',
  '    const { createServer: createViteServer } = await import("vite");\n    const vite = await createViteServer({'
);

// 3. Export app and conditionally start
code = code.replace(
  'startServer();',
  'if (!process.env.VERCEL) {\n  startServer();\n}\n\nexport default app;'
);

fs.writeFileSync('server.ts', code);
