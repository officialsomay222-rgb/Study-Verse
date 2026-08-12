const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// Update imports
code = code.replace(
  "import React, { useState, useEffect } from 'react';",
  "import React, { useState, useEffect, Suspense, lazy } from 'react';"
);

// Remove static AIChat import
code = code.replace(
  "import { AIChat } from './components/AIChat';",
  "const AIChat = lazy(() => import('./components/AIChat').then(m => ({ default: m.AIChat })));"
);

// Add Loading UI inside the Suspense fallback
const fallbackLoader = `
<Suspense fallback={
          <div className="fixed inset-0 z-[100] overflow-hidden overscroll-none flex flex-col items-center justify-center transition-all duration-300" style={{ backgroundColor: isDark ? '#090C15' : '#ffffff' }}>
            <div className="flex flex-col items-center gap-6">
              <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-indigo-500/10 to-purple-500/10 flex items-center justify-center shadow-sm relative">
                <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin"></div>
                <div className="w-8 h-8 rounded-full bg-indigo-500/5 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"></div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 h-6">
                <div className="w-2 h-2 rounded-full bg-indigo-500/80 animate-[bounce_1s_infinite] shadow-[0_0_8px_rgba(99,102,241,0.6)]" style={{ animationDelay: '0s' }}></div>
                <div className="w-2 h-2 rounded-full bg-indigo-500/80 animate-[bounce_1s_infinite] shadow-[0_0_8px_rgba(99,102,241,0.6)]" style={{ animationDelay: '0.2s' }}></div>
                <div className="w-2 h-2 rounded-full bg-indigo-500/80 animate-[bounce_1s_infinite] shadow-[0_0_8px_rgba(99,102,241,0.6)]" style={{ animationDelay: '0.4s' }}></div>
              </div>
            </div>
          </div>
        }>
          <AIChat
            module={activeAIModule}
            isDark={isDark}
            onClose={() => setActiveAIModule(null)}
            userAvatar={user.avatarUrl}
            userName={user.name}
            ownerAvatar={ownerConfig.avatarUrl}
          />
        </Suspense>
`;

code = code.replace(
  /<AIChat[\s\S]*?\/>/,
  fallbackLoader.trim()
);

fs.writeFileSync('src/App.tsx', code);
console.log("Patched App.tsx for lazy loading AIChat");
