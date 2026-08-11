const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

code = code.replace(
  'const { message, history } = req.body;',
  'const { message, history, userName } = req.body;\n    const aiName = "Manu";\n    const studentName = userName || "the student";'
);

code = code.replace(
  'systemInstruction: "You are an advanced AI Study Bot. You act as a personal tutor to help the student learn effectively. Provide highly professional, well-structured answers using Markdown. Use clear headings, bullet points, and **tables** wherever data, comparisons, or structured information is presented. Keep your tone encouraging and educational."',
  'systemInstruction: `You are an advanced AI Study Bot named ${aiName}. You act as a personal tutor to help the student, named ${studentName}, learn effectively. Address the student by their name when appropriate. Provide highly professional, well-structured answers using Markdown. Use clear headings, bullet points, and **tables** wherever data, comparisons, or structured information is presented. Keep your tone encouraging and educational.`'
);

fs.writeFileSync('server.ts', code);
