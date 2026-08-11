const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// Add imports if they don't exist
if (!code.includes("import ReactMarkdown")) {
  code = code.replace(
    "import React, { useState, useRef, useEffect } from 'react';",
    "import React, { useState, useRef, useEffect } from 'react';\nimport ReactMarkdown from 'react-markdown';\nimport remarkGfm from 'remark-gfm';"
  );
}

// Replace the message text rendering
code = code.replace(
  '<p className="text-[14px] leading-[1.6] whitespace-pre-wrap">{msg.text}</p>',
  `<div className="markdown-body text-[15.5px] leading-[1.7]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
              </div>`
);

fs.writeFileSync('src/components/AIChat.tsx', code);
