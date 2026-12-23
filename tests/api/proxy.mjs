// Meniru gateway Supabase: /rest/v1/* -> PostgREST (port 3000). Dengarkan di port 3001.
import http from 'http'
http.createServer((req, res) => {
  const path = req.url.replace(/^\/rest\/v1/, '') || '/'
  const up = http.request({ host: '127.0.0.1', port: 3000, path, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
  up.on('error', (e) => { res.writeHead(502); res.end(String(e)) })
  req.pipe(up)
}).listen(3001, '127.0.0.1')
