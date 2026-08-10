const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Replace props interface
code = code.replace(
  'interface AIChatProps {',
  `import { AppModule } from '../types';

interface AIChatProps {
  module: AppModule;`
);

// Replace component signature
code = code.replace(
  'export const AIChat: React.FC<AIChatProps> = ({ isDark, onClose, userAvatar }) => {',
  'export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar }) => {'
);

// Replace initial message
code = code.replace(
  "text: 'Hello! I am Manus AI. How can I help you today?'",
  "`Hello! I am \${module.name}. I am an advanced AI Study Bot. How can I help you today?`"
);

fs.writeFileSync('src/components/AIChat.tsx', code);
