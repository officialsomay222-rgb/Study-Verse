const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

code = code.replace(
  'const STORE_PATH = path.join(process.cwd(), "store.json");',
  'const STORE_PATH = process.env.VERCEL ? path.join("/tmp", "store.json") : path.join(process.cwd(), "store.json");'
);

fs.writeFileSync('server.ts', code);
