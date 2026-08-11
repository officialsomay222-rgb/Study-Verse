const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

code = code.replace(
  '    </div>\n    </>\n  );\n};',
  '    </div>\n    </div>\n    </>\n  );\n};'
);

fs.writeFileSync('src/components/AIChat.tsx', code);
