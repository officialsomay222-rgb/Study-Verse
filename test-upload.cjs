const http = require('http');

const data = JSON.stringify({
  pin: '7777',
  modules: [
    {
      id: 1,
      name: 'Test',
      imageUrl: 'data:image/png;base64,' + Buffer.alloc(1000000).toString('base64')
    }
  ]
});

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/admin/modules',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
}, (res) => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => console.log('Response:', res.statusCode, body));
});

req.write(data);
req.end();
