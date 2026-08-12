const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

// The main return statement is at line 350:
// return (
//   <div className={`min-h-screen ...
// Let's wrap the contents from <Header> down to the Bottom Navigation Bar in a hidden div when activeAIModule is true.

code = code.replace(
  '{/* Header */}',
  '<div style={{ display: activeAIModule ? "none" : "block" }}>\n      {/* Header */}'
);

code = code.replace(
  '{/* AI Chat Overlay */}',
  '</div>\n      {/* AI Chat Overlay */}'
);

fs.writeFileSync('src/App.tsx', code);
console.log("Patched App.tsx leak");
