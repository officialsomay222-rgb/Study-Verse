const fs = require('fs');
let code = fs.readFileSync('src/components/AIChat.tsx', 'utf-8');

// 1. Remove touch-none from the outer wrapper
code = code.replace(
    'className="fixed inset-0 z-[100] overscroll-none touch-none"',
    'className="fixed inset-0 z-[100] overflow-hidden overscroll-none"'
);

// 2. Clean up the scroll container
code = code.replace(
    'className="flex-1 overflow-y-auto touch-pan-y overscroll-none overscroll-y-none relative z-10 p-5 pb-32 space-y-5 scroll-smooth"',
    'className="flex-1 overflow-y-auto overscroll-none relative z-10 p-5 pb-32 space-y-5 scroll-smooth"'
);

// 3. Make sure body overflow is handled properly for iOS Webviews
// By setting document.body.style.position = 'fixed' when chat opens, but we need to do it without losing scroll position.
// Actually, if we just rely on `overscroll-none` on the outer fixed div, and `overflow-y-auto` on the inner, it should work fine, but let's check the useEffect.
fs.writeFileSync('src/components/AIChat.tsx', code);
console.log("Fixed WebView scrolling");
