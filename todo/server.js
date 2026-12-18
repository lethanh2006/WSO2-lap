const http = require('node:http');

const todos = []; // dữ liệu nằm trong RAM: tắt container là mất
let nextId = 1;

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  console.log(req.method, req.url, '| header:', Object.keys(req.headers).join(', '));

  if (req.method === 'GET' && path === '/health') return send(res, 200, { status: 'ok' });
  if (req.method === 'GET' && path === '/todos') return send(res, 200, todos);

  if (req.method === 'POST' && path === '/todos') {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return send(res, 400, { error: 'Body không phải JSON' });
      }
      if (!body || typeof body.title !== 'string' || !body.title.trim()) {
        return send(res, 400, { error: 'Thiếu title' });
      }
      const todo = { id: nextId++, title: body.title.trim(), done: false };
      todos.push(todo);
      send(res, 201, todo);
    });
    return;
  }

  send(res, 404, { error: 'Không có route này' });
});

server.listen(3000, () => console.log('Todo đang chạy ở cổng 3000'));
process.on('SIGTERM', () => process.exit(0)); // để docker stop tắt ngay, không phải đợi 10 giây