const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// Replace the lazy import with a regular one
code = code.replace(
  "const AIChat = lazy(() => import('./components/AIChat').then(m => ({ default: m.AIChat })));",
  "import { AIChat } from './components/AIChat';"
);

// Remove the Suspense wrapping around AIChat
const startSuspense = '<Suspense fallback={';
const endSuspense = '</Suspense>';
const idx1 = code.indexOf(startSuspense);
const idx2 = code.indexOf(endSuspense);

if (idx1 !== -1 && idx2 !== -1) {
  let before = code.substring(0, idx1);
  let after = code.substring(idx2 + endSuspense.length);
  
  let chatBlock = `        <AIChat
          module={activeAIModule}
          isDark={isDark}
          onClose={() => setActiveAIModule(null)}
          userAvatar={user.avatarUrl}
          userName={user.name}
          ownerAvatar={ownerConfig.avatarUrl}
        />
`;
  code = before + chatBlock + after;
}

fs.writeFileSync('src/App.tsx', code);
console.log("Removed Suspense and lazy loading");
