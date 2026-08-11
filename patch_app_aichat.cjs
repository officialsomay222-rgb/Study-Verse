const fs = require('fs');

let appCode = fs.readFileSync('src/App.tsx', 'utf-8');
appCode = appCode.replace(
  'userAvatar={user.avatarUrl}',
  'userAvatar={user.avatarUrl}\n          userName={user.name}'
);
fs.writeFileSync('src/App.tsx', appCode);

let chatCode = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');
chatCode = chatCode.replace(
  'interface AIChatProps {',
  'interface AIChatProps {\n  userName: string;'
);
chatCode = chatCode.replace(
  'export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar, ownerAvatar }) => {',
  'export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar, ownerAvatar, userName }) => {'
);
fs.writeFileSync('src/components/AIChat.tsx', chatCode);
