const fs = require('fs');
let code = fs.readFileSync('index.html', 'utf-8');

code = code.replace(
  'viewport-fit=cover, maximum-scale=1.0, user-scalable=0',
  'viewport-fit=cover, maximum-scale=1.0, user-scalable=0, interactive-widget=resizes-content'
);

fs.writeFileSync('index.html', code);
