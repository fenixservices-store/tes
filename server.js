const http = require('http');
const fs = require('fs');
const path = require('path');

const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
const orders = [];
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.toString().split(',')[0].trim().replace(/^::ffff:/, '');
  }
  return (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}

function isAllowedIp(ip) {
  const normalized = (ip || '').replace(/^::ffff:/, '');
  return ['192.168.1.1'].includes(normalized);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, callback) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    try {
      callback(body ? JSON.parse(body) : {});
    } catch {
      callback({});
    }
  });
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado');
      return;
    }

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && url.pathname === '/check-admin-access') {
    const ip = getClientIp(req);
    if (isAllowedIp(ip)) {
      sendJson(res, 200, { ok: true, message: 'Acesso permitido', ip });
    } else {
      sendJson(res, 403, { ok: false, message: 'Acesso negado: IP não autorizado', ip });
    }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/login') {
    readJsonBody(req, (body) => {
      const ip = getClientIp(req);
      const isValid = body.username === 'fenix' && body.password === 'fenix' && isAllowedIp(ip);
      if (isValid) {
        sendJson(res, 200, { ok: true, message: 'Acesso liberado', ip });
      } else {
        sendJson(res, 401, { ok: false, message: 'Credenciais inválidas ou IP não autorizado' });
      }
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/orders') {
    sendJson(res, 200, orders);
    return;
  }

  if (req.method === 'POST' && url.pathname === '/orders') {
    readJsonBody(req, (body) => {
      const order = {
        id: Date.now(),
        service: body.service || 'Serviço não informado',
        whatsapp: body.whatsapp || '',
        amount: null,
        status: 'pendente',
        createdAt: new Date().toLocaleString('pt-BR')
      };
      orders.push(order);
      sendJson(res, 200, { ok: true, order });
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/confirm-order') {
    readJsonBody(req, (body) => {
      const order = orders[Number(body.index)];
      if (!order) {
        sendJson(res, 404, { ok: false, message: 'Pedido não encontrado' });
        return;
      }

      order.amount = body.amount;
      order.status = 'confirmado';
      const cleanWhatsapp = String(order.whatsapp).replace(/\D/g, '');
      const message = `Olá! Seu pedido de ${order.service} foi confirmado. O valor final ficou em R$ ${Number(order.amount).toFixed(2)}. A Fênix Serviços agradece!`;
      const waLink = `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(message)}`;
      sendJson(res, 200, { ok: true, waLink });
    });
    return;
  }

  const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname;
  const filePath = path.join(publicDir, requestedPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    serveStaticFile(res, filePath);
    return;
  }

  if (requestedPath === '/admin' || requestedPath === '/servicos' || requestedPath === '/pagamento' || requestedPath === '/login') {
    serveStaticFile(res, path.join(publicDir, `${requestedPath}.html`));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Página não encontrada');
});

server.listen(port, () => {
  console.log(`Servidor rodando em http://localhost:${port}`);
});
