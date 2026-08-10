const fs = require('fs');
let code = fs.readFileSync('src/components/WebGLCanvas.tsx', 'utf-8');

// We want to delete everything from "    // Render central animated infinity loop"
// to the end of the loop that draws particles, just before "    gl_FragColor = vec4(clamp(color, 0.0, 1.0), clamp(alpha, 0.0, 1.0));"

const startToken = "    // Render central animated infinity loop";
const endToken = "    gl_FragColor = vec4(clamp(color, 0.0, 1.0), clamp(alpha, 0.0, 1.0));";

const startIndex = code.indexOf(startToken);
const endIndex = code.indexOf(endToken);

if (startIndex !== -1 && endIndex !== -1) {
  code = code.substring(0, startIndex) + code.substring(endIndex);
  fs.writeFileSync('src/components/WebGLCanvas.tsx', code);
  console.log("Patched successfully");
} else {
  console.log("Could not find tokens");
}
